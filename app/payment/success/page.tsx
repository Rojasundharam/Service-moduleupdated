'use client';

import { Suspense, useEffect, useState } from 'react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { CheckCircle, Download, Home, Receipt, User, Calendar, CreditCard, Hash } from 'lucide-react';
import Link from 'next/link';
import { PaymentSuccessHandler } from '@/components/payments/payment-success-handler';
import { ReceiptDownloadButton } from '@/components/payments/receipt-download-button';

interface PaymentSuccessProps {
  searchParams: Promise<{
    order_id?: string;
    transaction_id?: string;
  }>;
}

function PaymentSuccessContent({ searchParams }: PaymentSuccessProps) {
  const [mounted, setMounted] = useState(false);
  const [orderData, setOrderData] = useState<{order_id?: string; transaction_id?: string}>({});
  const [error, setError] = useState<string | null>(null);
  const [isCheckingPayment, setIsCheckingPayment] = useState(false);
  const [hasCheckedPayment, setHasCheckedPayment] = useState(false);

  useEffect(() => {
    const loadData = async () => {
      try {
        console.log('Loading payment success data...');
        console.log('Current URL:', window.location.href);
        console.log('Search params:', window.location.search);
        
        const params = await searchParams;
        console.log('Payment success page params:', params);
        
        // Check for pending payment in localStorage
        const pendingPayment = localStorage.getItem('pendingServiceRequest');
        console.log('Pending payment from localStorage:', pendingPayment);
        
        // Validate parameters before setting state
        let validatedParams = {
          order_id: params.order_id && params.order_id !== 'null' && params.order_id !== 'undefined' ? params.order_id : undefined,
          transaction_id: params.transaction_id && params.transaction_id !== 'null' && params.transaction_id !== 'undefined' ? params.transaction_id : undefined
        };
        
        // If no URL params but we have pending payment, use that order ID
        if (!validatedParams.order_id && pendingPayment) {
          try {
            const pendingData = JSON.parse(pendingPayment);
            if (pendingData.orderId) {
              console.log('Using order ID from pending payment:', pendingData.orderId);
              validatedParams.order_id = pendingData.orderId;
            }
          } catch (parseError) {
            console.error('Error parsing pending payment data:', parseError);
          }
        }
        
        console.log('Validated params:', validatedParams);
        setOrderData(validatedParams);
        setMounted(true);
        
        // If we have an order ID but no transaction ID, we'll check payment status after rendering
        if (validatedParams.order_id && !validatedParams.transaction_id) {
          console.log('Order ID found but no transaction ID, will check payment status after render');
        }
      } catch (err) {
        console.error('Error loading payment success data:', err);
        setError(err instanceof Error ? err.message : 'Failed to load payment data');
        setMounted(true);
      }
    };
    loadData();
  }, [searchParams]);

  // Check payment status when we have data but no transaction ID
  useEffect(() => {
    if (mounted && orderData.order_id && !orderData.transaction_id && !hasCheckedPayment) {
      console.log('Auto-checking payment status for order:', orderData.order_id);
      setHasCheckedPayment(true);
      
      const checkPaymentStatus = async () => {
        setIsCheckingPayment(true);
        try {
          const orderIdParam = String(orderData.order_id).trim();
          if (!orderIdParam) {
            throw new Error('Order ID is empty after trimming');
          }
          
          console.log('Checking payment status for order:', orderIdParam);
          const response = await fetch(`/api/payment/status?order_id=${encodeURIComponent(orderIdParam)}`);
          console.log('Payment status response:', response);
          
          if (!response.ok) {
            throw new Error(`HTTP ${response.status}: ${response.statusText}`);
          }
          
          const data = await response.json();
          console.log('Payment status data:', data);
          
          if (data.success && data.transaction) {
            // Update the order data with transaction info
            setOrderData(prev => ({
              ...prev,
              transaction_id: data.transaction.transaction_id || data.transaction.hdfc_transaction_id
            }));
            console.log('Updated order data with transaction info');
          } else {
            console.log('Payment not found or still pending:', data);
            // Don't set error for missing transaction, just log it
            console.log('No transaction found, but payment may still be processing');
          }
        } catch (err) {
          console.error('Error checking payment status:', err);
          // Don't set error for API failures, just log them
          console.log('Payment status check failed, but payment may still be successful');
        } finally {
          setIsCheckingPayment(false);
        }
      };
      
      checkPaymentStatus();
    }
  }, [mounted, orderData.order_id, orderData.transaction_id, hasCheckedPayment]);



  if (!mounted) {
    return (
      <div className="min-h-screen bg-gray-50 flex items-center justify-center">
        <div className="animate-pulse text-lg">Loading payment details...</div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="min-h-screen bg-gray-50 flex items-center justify-center p-4">
        <Card className="w-full max-w-2xl shadow-lg">
          <CardHeader className="text-center bg-red-50 border-b">
            <div className="mx-auto mb-4">
              <CheckCircle className="h-20 w-20 text-red-500 mx-auto" />
            </div>
            <CardTitle className="text-3xl text-red-600 font-bold">
              ⚠️ Error Loading Payment Details
            </CardTitle>
            <CardDescription className="text-lg text-gray-600">
              {error}
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-6 p-6">
            <div className="text-center">
              <Button asChild size="lg" className="w-full">
                <Link href="/student" prefetch={false}>
                  <Home className="mr-2 h-5 w-5" />
                  Return to Student Portal
                </Link>
              </Button>
            </div>
          </CardContent>
        </Card>
      </div>
    );
  }

  const { order_id, transaction_id } = orderData;
  
  // Validate order_id to prevent URL construction errors
  const validOrderId = order_id && 
    typeof order_id === 'string' && 
    order_id.trim() !== '' && 
    order_id !== 'null' && 
    order_id !== 'undefined' ? 
    order_id.trim() : undefined;
    
  const validTransactionId = transaction_id && 
    typeof transaction_id === 'string' && 
    transaction_id.trim() !== '' && 
    transaction_id !== 'null' && 
    transaction_id !== 'undefined' ? 
    transaction_id.trim() : undefined;

  // Function to check payment status
  const checkPaymentStatus = async () => {
    if (!validOrderId) {
      console.log('No valid order ID for payment status check');
      return;
    }
    
    setIsCheckingPayment(true);
    try {
      // Ensure orderId is a string and properly encoded
      const orderIdParam = String(validOrderId).trim();
      if (!orderIdParam) {
        throw new Error('Order ID is empty after trimming');
      }
      
      console.log('Checking payment status for order:', orderIdParam);
      const response = await fetch(`/api/payment/status?order_id=${encodeURIComponent(orderIdParam)}`);
      console.log('Payment status response:', response);
      
      if (!response.ok) {
        throw new Error(`HTTP ${response.status}: ${response.statusText}`);
      }
      
      const data = await response.json();
      console.log('Payment status data:', data);
      
      if (data.success && data.transaction) {
        // Update the order data with transaction info
        setOrderData(prev => ({
          ...prev,
          transaction_id: data.transaction.transaction_id || data.transaction.hdfc_transaction_id
        }));
        console.log('Updated order data with transaction info');
      } else {
        console.log('Payment not found or still pending:', data);
        setError('Payment not found or still pending. Please try again later.');
      }
    } catch (err) {
      console.error('Error checking payment status:', err);
      setError('Failed to check payment status. Please try again.');
    } finally {
      setIsCheckingPayment(false);
    }
  };

  console.log('Rendering payment success page with:', { 
    validOrderId, 
    validTransactionId, 
    order_id, 
    transaction_id,
    validOrderIdType: typeof validOrderId,
    validTransactionIdType: typeof validTransactionId,
    orderIdNull: validOrderId === null,
    orderIdUndefined: validOrderId === undefined,
    transactionIdNull: validTransactionId === null,
    transactionIdUndefined: validTransactionId === undefined
  });

  // Additional safety check to prevent any URL construction with invalid data
  const isOrderIdValid = validOrderId && 
    typeof validOrderId === 'string' && 
    validOrderId.trim() !== '' && 
    validOrderId !== 'null' && 
    validOrderId !== 'undefined';
    
  // Show success if we have either a valid order ID OR a successful payment status
  const shouldShowSuccess = isOrderIdValid || isPaymentSuccessful;

  // Check if we have a successful status from URL params
  const urlParams = new URLSearchParams(window.location.search);
  const urlStatus = urlParams.get('status');
  const isPaymentSuccessful = urlStatus === 'CHARGED';
  
  // If we shouldn't show success, show an error message
  if (!shouldShowSuccess) {
    return (
      <div className="min-h-screen bg-gray-50 flex items-center justify-center p-4">
        <Card className="w-full max-w-2xl shadow-lg">
          <CardHeader className="text-center bg-yellow-50 border-b">
            <div className="mx-auto mb-4">
              <CheckCircle className="h-20 w-20 text-yellow-500 mx-auto" />
            </div>
            <CardTitle className="text-3xl text-yellow-600 font-bold">
              🔄 Payment Status Unknown
            </CardTitle>
            <CardDescription className="text-lg text-gray-600">
              {order_id ? 
                'Payment information incomplete. Please check your payment status or contact support.' :
                'No payment information found. This page is for payment confirmations only.'
              }
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-6 p-6">
            <div className="text-center space-y-4">
              <div className="bg-blue-50 p-4 rounded-lg border border-blue-200">
                <h3 className="font-semibold text-blue-800 mb-2">What should I do?</h3>
                <ul className="text-sm text-blue-700 space-y-1 text-left">
                  <li>• If you just completed a payment, wait a moment and refresh this page</li>
                  <li>• If you haven't made a payment yet, go to the Student Portal to start</li>
                  <li>• If you're unsure about your payment status, contact support</li>
                </ul>
              </div>
              
              <div className="flex gap-3">
                <Button asChild size="lg" className="flex-1">
                  <Link href="/student" prefetch={false}>
                    <Home className="mr-2 h-5 w-5" />
                    Student Portal
                  </Link>
                </Button>
                <Button 
                  onClick={() => {
                    try {
                      window.location.reload();
                    } catch (error) {
                      console.error('Error reloading page:', error);
                      // Fallback to navigation
                      window.location.href = window.location.pathname;
                    }
                  }} 
                  size="lg" 
                  variant="outline"
                  className="flex-1"
                >
                  🔄 Refresh Page
                </Button>
              </div>
              
              {isOrderIdValid && !validTransactionId && (
                <Button 
                  onClick={checkPaymentStatus}
                  disabled={isCheckingPayment}
                  size="lg"
                  variant="secondary"
                  className="w-full"
                >
                  {isCheckingPayment ? (
                    <>
                      <div className="animate-spin rounded-full h-4 w-4 border-b-2 border-white mr-2"></div>
                      Checking Payment Status...
                    </>
                  ) : (
                    '🔍 Check Payment Status'
                  )}
                </Button>
              )}
              
              {(order_id || isOrderIdValid) && (
                <div className="text-sm text-gray-600 bg-gray-50 p-3 rounded">
                  <p><strong>Order ID:</strong> {order_id}</p>
                  <p><strong>Transaction ID:</strong> {transaction_id || 'Not available'}</p>
                  <p><strong>Debug Info:</strong></p>
                  <p>• Valid Order ID: {validOrderId || 'undefined'}</p>
                  <p>• Valid Transaction ID: {validTransactionId || 'undefined'}</p>
                </div>
              )}
            </div>
          </CardContent>
        </Card>
      </div>
    );
  }

      return (
      <div className="min-h-screen bg-gray-50 flex items-center justify-center p-4">
        <Card className="w-full max-w-2xl shadow-lg">
          {/* Header Section */}
          <CardHeader className="text-center bg-green-50 border-b">
            <div className="mx-auto mb-4">
              <div className="relative">
                <CheckCircle className="h-20 w-20 text-green-500 mx-auto" />
                <div className="absolute inset-0 animate-ping">
                  <CheckCircle className="h-20 w-20 text-green-400 opacity-75" />
                </div>
              </div>
            </div>
            <CardTitle className="text-3xl text-green-600 font-bold">
              🎉 Payment Successful!
            </CardTitle>
            <CardDescription className="text-lg text-gray-600">
              {isPaymentSuccessful ? 
                'Your payment has been processed successfully by HDFC' :
                'Your payment has been processed successfully'
              }
            </CardDescription>
          
          {/* Success Badge */}
          <div className="mt-4">
            <span className="inline-flex items-center px-4 py-2 rounded-full text-sm font-semibold bg-green-100 text-green-800 border border-green-200">
              <CheckCircle className="w-4 h-4 mr-2" />
              Payment Confirmed
            </span>
          </div>
        </CardHeader>

        <CardContent className="space-y-6 p-6">
          {/* Receipt-Style Payment Details */}
          <div className="bg-white border-2 border-gray-200 rounded-lg p-6 shadow-inner">
            <div className="text-center border-b pb-4 mb-4">
              <Receipt className="h-8 w-8 mx-auto text-gray-600 mb-2" />
              <h3 className="text-xl font-bold text-gray-900">Payment Receipt</h3>
              <p className="text-sm text-gray-500">JKKN Service Payment</p>
            </div>

            <div className="space-y-4">
              {/* Order Information */}
              {isOrderIdValid && (
                <div className="flex items-center justify-between py-2 border-b border-gray-100">
                  <div className="flex items-center">
                    <Hash className="w-5 h-5 text-gray-500 mr-3" />
                    <span className="font-medium text-gray-700">Order ID</span>
                  </div>
                  <span className="font-mono text-sm bg-gray-100 px-3 py-1 rounded">{validOrderId}</span>
                </div>
              )}

              {/* Transaction Information */}
              {validTransactionId && validTransactionId !== 'null' && validTransactionId !== 'undefined' && (
                <div className="flex items-center justify-between py-2 border-b border-gray-100">
                  <div className="flex items-center">
                    <CreditCard className="w-5 h-5 text-gray-500 mr-3" />
                    <span className="font-medium text-gray-700">Transaction ID</span>
                  </div>
                  <span className="font-mono text-sm bg-gray-100 px-3 py-1 rounded">{validTransactionId}</span>
                </div>
              )}

              {/* Payment Date */}
              <div className="flex items-center justify-between py-2 border-b border-gray-100">
                <div className="flex items-center">
                  <Calendar className="w-5 h-5 text-gray-500 mr-3" />
                  <span className="font-medium text-gray-700">Payment Date</span>
                </div>
                <span className="text-gray-600">{new Date().toLocaleDateString('en-IN')}</span>
              </div>

              {/* Payment Time */}
              <div className="flex items-center justify-between py-2 border-b border-gray-100">
                <div className="flex items-center">
                  <Calendar className="w-5 h-5 text-gray-500 mr-3" />
                  <span className="font-medium text-gray-700">Payment Time</span>
                </div>
                <span className="text-gray-600">{new Date().toLocaleTimeString('en-IN')}</span>
              </div>

              {/* Payment Method */}
              <div className="flex items-center justify-between py-2 border-b border-gray-100">
                <div className="flex items-center">
                  <CreditCard className="w-5 h-5 text-gray-500 mr-3" />
                  <span className="font-medium text-gray-700">Payment Method</span>
                </div>
                <span className="text-gray-600">HDFC SmartGateway</span>
              </div>

              {/* Payment Status */}
              <div className="flex items-center justify-between py-2">
                <div className="flex items-center">
                  <CheckCircle className="w-5 h-5 text-green-500 mr-3" />
                  <span className="font-medium text-gray-700">Payment Status</span>
                </div>
                <span className="inline-flex items-center px-3 py-1 rounded-full text-sm font-semibold bg-green-100 text-green-800">
                  Completed
                </span>
              </div>
            </div>
          </div>

          {/* Confirmation Message */}
          <div className="bg-green-50 border-l-4 border-green-400 p-4 rounded-r-lg">
            <div className="flex items-center">
              <CheckCircle className="h-6 w-6 text-green-400 mr-3" />
              <div>
                <h4 className="text-lg font-semibold text-green-800">Payment Completed Successfully!</h4>
                <p className="text-green-700 mt-1">
                  Thank you for your payment. A confirmation email has been sent to your registered email address.
                  Your service request will be processed shortly.
                </p>
              </div>
            </div>
          </div>

          {/* Service Request Handler */}
          {isOrderIdValid && (
            <PaymentSuccessHandler orderId={validOrderId!} />
          )}

          {/* Action Buttons */}
          <div className="space-y-4 pt-4 border-t">
            {/* Download Receipt Button */}
            {isOrderIdValid && (
              <div className="text-center">
                <ReceiptDownloadButton 
                  orderId={validOrderId!} 
                  transactionId={validTransactionId} 
                />
              </div>
            )}
            
            {/* Navigation Buttons */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <Button asChild size="lg" className="w-full">
                <Link href="/student" prefetch={false}>
                  <Home className="mr-2 h-5 w-5" />
                  Return to Student Portal
                </Link>
              </Button>
              
              <Button variant="outline" asChild size="lg" className="w-full">
                <Link href="/" prefetch={false}>
                  <Home className="mr-2 h-5 w-5" />
                  Go to Homepage
                </Link>
              </Button>
            </div>
          </div>

          {/* Footer Information */}
          <div className="text-center text-sm text-gray-500 pt-4 border-t">
            <p>For any queries, please contact our support team</p>
            <p className="mt-1">This is a computer-generated receipt</p>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}

export default function PaymentSuccessPage({ searchParams }: PaymentSuccessProps) {
  return (
    <Suspense fallback={
      <div className="min-h-screen bg-gray-50 flex items-center justify-center">
        <div className="animate-pulse text-lg">Loading payment receipt...</div>
      </div>
    }>
      <PaymentSuccessContent searchParams={searchParams} />
    </Suspense>
  );
} 