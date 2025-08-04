import { NextRequest, NextResponse } from 'next/server';
import { hdfcPaymentService } from '@/lib/hdfc-payment';
import { HDFCPaymentResponse } from '@/lib/types/payment';
import { transactionTrackingService } from '@/lib/transaction-tracking';
import { securityValidationService } from '@/lib/security-validation';

export async function POST(request: NextRequest) {
  try {
    // Get consistent base URL with fallbacks
    const baseUrl = process.env.NEXT_PUBLIC_APP_URL || process.env.NEXT_PUBLIC_BASE_URL || 'http://localhost:3000';
    
    // HDFC sends form data, not JSON
    const formData = await request.formData();
    
    // Log all form data received
    console.log('Raw form data from HDFC:');
    for (const [key, value] of formData.entries()) {
      console.log(`  ${key}: ${value}`);
    }
    
    // Extract payment response data - check for alternative field names
    const paymentResponse: HDFCPaymentResponse = {
      order_id: formData.get('order_id') as string,
      transaction_id: (formData.get('transaction_id') || formData.get('txn_id') || formData.get('gateway_transaction_id')) as string,
      amount: (formData.get('amount') || formData.get('transaction_amount')) as string,
      currency: (formData.get('currency') || 'INR') as string,
      status: formData.get('status') as string,
      status_id: formData.get('status_id') as string,
      bank_ref_no: (formData.get('bank_ref_no') || formData.get('rrn')) as string,
      payment_method: (formData.get('payment_method') || formData.get('payment_method_type')) as string,
      signature: formData.get('signature') as string,
      customer_id: formData.get('customer_id') as string,
      customer_email: formData.get('customer_email') as string,
      customer_phone: formData.get('customer_phone') as string,
      merchant_id: (formData.get('merchant_id') || formData.get('client_id')) as string,
      merchant_reference: (formData.get('merchant_reference') || formData.get('order_id')) as string,
      gateway_response_code: (formData.get('gateway_response_code') || formData.get('resp_code')) as string,
      gateway_response_message: (formData.get('gateway_response_message') || formData.get('resp_message')) as string,
      gateway_reference_number: (formData.get('gateway_reference_number') || formData.get('gateway_reference_id')) as string
    };

    console.log('HDFC Payment Response Received:', {
      order_id: paymentResponse.order_id,
      status: paymentResponse.status,
      amount: paymentResponse.amount,
      transaction_id: paymentResponse.transaction_id
    });

    // Create verification params with all form data
    const verificationParams = Object.fromEntries(formData.entries());
    
    // Validate signature to prevent tampering
    const signatureValid = hdfcPaymentService.verifySignature(verificationParams);
    
    // Get the computed hash for database storage
    let computedHash = null;
    try {
      // The computed hash should be available in the logs
      computedHash = signatureValid ? 'signature_verified' : 'signature_failed';
    } catch (error) {
      console.error('Error getting computed hash:', error);
    }
    
    // Verify signature to prevent tampering
    console.log('Signature verification result:', signatureValid);
    
    if (!signatureValid) {
      console.error('SECURITY ALERT: Invalid signature in payment response', {
        order_id: paymentResponse.order_id,
        received_signature: paymentResponse.signature,
        clientIP: request.headers.get('x-forwarded-for') || 'unknown',
        userAgent: request.headers.get('user-agent') || 'unknown',
        timestamp: new Date().toISOString()
      });

      // Log security violation
      await transactionTrackingService.logSecurityEvent({
        eventType: 'invalid_signature',
        severity: 'critical',
        description: 'Payment response received with invalid signature',
        eventData: {
          orderId: paymentResponse.order_id,
          transactionId: paymentResponse.transaction_id,
          receivedSignature: paymentResponse.signature
        }
      });

      return NextResponse.json(
        { error: 'Invalid payment response signature' },
        { status: 400 }
      );
    }

    // CRITICAL: Validate amount against original transaction
    const originalTransaction = await transactionTrackingService.getTransactionByOrderId(paymentResponse.order_id);
    
    if (!originalTransaction) {
      console.error('SECURITY ALERT: Payment response for unknown order', {
        order_id: paymentResponse.order_id,
        clientIP: request.headers.get('x-forwarded-for') || 'unknown',
        timestamp: new Date().toISOString()
      });

      await transactionTrackingService.logSecurityEvent({
        eventType: 'unknown_order_response',
        severity: 'critical',
        description: 'Payment response received for non-existent order',
        eventData: {
          orderId: paymentResponse.order_id,
          amount: paymentResponse.amount
        }
      });

      return NextResponse.json(
        { error: 'Invalid order ID' },
        { status: 400 }
      );
    }

    // Validate amount matches original transaction
    const originalAmount = parseFloat(originalTransaction.amount.toString());
    const responseAmount = parseFloat(paymentResponse.amount);
    
    if (Math.abs(originalAmount - responseAmount) > 0.01) {
      console.error('SECURITY ALERT: Payment amount manipulation detected', {
        order_id: paymentResponse.order_id,
        originalAmount,
        responseAmount,
        difference: responseAmount - originalAmount,
        clientIP: request.headers.get('x-forwarded-for') || 'unknown',
        timestamp: new Date().toISOString()
      });

      await transactionTrackingService.logSecurityEvent({
        eventType: 'amount_manipulation',
        severity: 'critical',
        description: 'Payment response amount does not match original transaction',
        eventData: {
          orderId: paymentResponse.order_id,
          originalAmount,
          responseAmount,
          difference: responseAmount - originalAmount
        }
      });

      return NextResponse.json(
        { error: 'Payment amount mismatch. Security violation logged.' },
        { status: 400 }
      );
    }

    // Comprehensive security validation including customer details
    const securityValidation = await securityValidationService.validatePaymentResponse(
      request,
      {
        orderId: paymentResponse.order_id,
        transactionId: paymentResponse.transaction_id,
        amount: paymentResponse.amount,
        status: paymentResponse.status,
        signature: paymentResponse.signature,
        customerName: `${formData.get('first_name') || ''} ${formData.get('last_name') || ''}`.trim(),
        customerEmail: paymentResponse.customer_email,
        customerPhone: paymentResponse.customer_phone
      }
    );

    if (!securityValidation.isValid) {
      console.error('SECURITY ALERT: Payment response failed validation', {
        orderId: paymentResponse.order_id,
        errors: securityValidation.errors,
        securityFlags: securityValidation.securityFlags,
        clientIP: request.headers.get('x-forwarded-for') || 'unknown',
        timestamp: new Date().toISOString()
      });

      return NextResponse.json(
        { 
          error: 'Payment validation failed',
          details: securityValidation.errors
        },
        { status: 400 }
      );
    }

    // If payment is successful, fetch complete transaction details from HDFC
    let completeTransactionData = paymentResponse;
    if (paymentResponse.status === 'CHARGED') {
      try {
        console.log('Fetching complete transaction details from HDFC for order:', paymentResponse.order_id);
        const orderStatus = await hdfcPaymentService.getPaymentStatus(paymentResponse.order_id);
        
        // Merge the complete data with the response
        completeTransactionData = {
          ...paymentResponse,
          transaction_id: orderStatus.transaction_id || paymentResponse.transaction_id,
          amount: orderStatus.amount || paymentResponse.amount,
          currency: orderStatus.currency || paymentResponse.currency || 'INR',
          bank_ref_no: orderStatus.bank_ref_no || paymentResponse.bank_ref_no,
          customer_email: orderStatus.customer_email || paymentResponse.customer_email,
          customer_id: orderStatus.customer_id || paymentResponse.customer_id,
          payment_method: orderStatus.payment_method || paymentResponse.payment_method
        };
        
        console.log('Complete transaction data retrieved:', {
          order_id: completeTransactionData.order_id,
          transaction_id: completeTransactionData.transaction_id,
          amount: completeTransactionData.amount,
          bank_ref_no: completeTransactionData.bank_ref_no
        });
      } catch (statusError) {
        console.error('Failed to fetch order status from HDFC:', statusError);
        // Continue with partial data if status fetch fails
      }
    }

    // Store transaction response in database
    try {
      console.log('Storing transaction response with data:', {
        orderId: completeTransactionData.order_id,
        transactionId: completeTransactionData.transaction_id,
        status: completeTransactionData.status,
        amount: completeTransactionData.amount,
        signatureValid,
        customerEmail: completeTransactionData.customer_email || 'sroja@jkkn.ac.in'
      });
      
      await transactionTrackingService.recordTransactionResponse({
        orderId: completeTransactionData.order_id,
        transactionId: completeTransactionData.transaction_id,
        status: completeTransactionData.status,
        hdfcResponse: completeTransactionData,
        formData: Object.fromEntries(formData.entries()),
        signatureData: {
          signature: paymentResponse.signature,
          verified: signatureValid,
          algorithm: 'HMAC-SHA256',
          computedHash: computedHash
        },
        ipAddress: request.headers.get('x-forwarded-for') || 'unknown',
        customerEmail: completeTransactionData.customer_email || 'sroja@jkkn.ac.in'
      });
      
      console.log('Transaction response stored successfully');
    } catch (dbError) {
      console.error('Failed to store transaction response:', dbError);
      // Continue processing even if database storage fails
    }

    // Determine redirect URL based on payment status
    let redirectUrl = `${baseUrl}/payment/failed`;
    
    // Build URL parameters safely
    const urlParams = new URLSearchParams();
    
    // Only append order_id if it's valid
    const validOrderId = paymentResponse.order_id && 
      typeof paymentResponse.order_id === 'string' && 
      paymentResponse.order_id.trim() !== '' && 
      paymentResponse.order_id !== 'null' && 
      paymentResponse.order_id !== 'undefined' ? 
      paymentResponse.order_id.trim() : undefined;
      
    if (validOrderId) {
      urlParams.append('order_id', validOrderId);
    }
    
    // Only append transaction_id if it's valid
    const validTransactionId = paymentResponse.transaction_id && 
      typeof paymentResponse.transaction_id === 'string' && 
      paymentResponse.transaction_id.trim() !== '' && 
      paymentResponse.transaction_id !== 'null' && 
      paymentResponse.transaction_id !== 'undefined' ? 
      paymentResponse.transaction_id.trim() : undefined;
      
    if (validTransactionId) {
      urlParams.append('transaction_id', validTransactionId);
    }
    
    // Only append status if it's valid
    if (paymentResponse.status && 
        typeof paymentResponse.status === 'string' && 
        paymentResponse.status.trim() !== '' && 
        paymentResponse.status !== 'null' && 
        paymentResponse.status !== 'undefined') {
      urlParams.append('status', paymentResponse.status.trim());
    }
    
    if (paymentResponse.status === 'CHARGED') {
      redirectUrl = `${baseUrl}/payment/success?${urlParams.toString()}`;
    } else if (paymentResponse.status === 'DECLINED') {
      redirectUrl = `${baseUrl}/payment/failed?${urlParams.toString()}`;
    } else if (paymentResponse.status === 'PENDING') {
      redirectUrl = `${baseUrl}/payment/pending?${urlParams.toString()}`;
    }

    console.log('Payment response processed successfully:', {
      order_id: paymentResponse.order_id,
      status: paymentResponse.status,
      redirect_url: redirectUrl,
      signature_valid: signatureValid,
      validOrderId,
      validTransactionId,
      urlParams: urlParams.toString()
    });

    // Redirect to API route that will handle POST to GET conversion
    try {
      const apiRedirectUrl = `${baseUrl}/api/payment/success?${urlParams.toString()}`;
      console.log('Attempting redirect to API route:', apiRedirectUrl);
      return NextResponse.redirect(apiRedirectUrl, 302);
    } catch (redirectError) {
      console.error('Error during redirect:', redirectError);
      // Fallback to a safe redirect
      const fallbackUrl = `${baseUrl}/payment/success`;
      console.log('Using fallback redirect to:', fallbackUrl);
      return NextResponse.redirect(fallbackUrl, 302);
    }

  } catch (error) {
    console.error('Payment response processing error:', error);
    
    // Log security event
    try {
      await transactionTrackingService.logSecurityEvent({
        eventType: 'payment_response_error',
        severity: 'high',
        description: `Failed to process payment response: ${error instanceof Error ? error.message : 'Unknown error'}`,
        eventData: { error: error instanceof Error ? error.message : 'Unknown error' }
      });
    } catch (logError) {
      console.error('Failed to log security event:', logError);
    }

    // Redirect to error page
    const baseUrl = process.env.NEXT_PUBLIC_APP_URL || 'http://localhost:3000';
    return NextResponse.redirect(`${baseUrl}/payment/error`);
  }
}

// GET method for backward compatibility (some gateways may use GET)
export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url);
    
    // Convert searchParams to body object
    const body: Record<string, string> = {};
    searchParams.forEach((value, key) => {
      body[key] = value;
    });
    
    console.log('HDFC Payment response received via GET:', body);

    // Handle both HDFC documentation field formats
    const transactionId = body.transaction_id || body.txn_id || null;
    const orderStatus = body.order_status || body.status;
    
    console.log('Transaction ID extracted (GET):', { 
      transaction_id: body.transaction_id,
      txn_id: body.txn_id,
      order_status: body.order_status,
      status: body.status,
      extracted_transaction_id: transactionId,
      extracted_status: orderStatus
    });

    // Verify signature
    const isSignatureValid = hdfcPaymentService.verifySignature(body);
    
    if (!isSignatureValid) {
      return NextResponse.redirect(`${process.env.NEXT_PUBLIC_APP_URL}/payment/error?message=signature_verification_failed`);
    }

    // Handle different statuses (using lowercase as per HDFC docs)
    const normalizedStatus = orderStatus?.toLowerCase();
    
    // Build URL parameters safely
    const urlParams = new URLSearchParams();
    
    // Only append order_id if it's valid
    const validOrderId = body.order_id && 
      typeof body.order_id === 'string' && 
      body.order_id.trim() !== '' && 
      body.order_id !== 'null' && 
      body.order_id !== 'undefined' ? 
      body.order_id.trim() : undefined;
      
    if (validOrderId) {
      urlParams.append('order_id', validOrderId);
    }
    
    // Only append transaction_id if it's valid
    const validTransactionId = transactionId && 
      typeof transactionId === 'string' && 
      transactionId.trim() !== '' && 
      transactionId !== 'null' && 
      transactionId !== 'undefined' ? 
      transactionId.trim() : undefined;
      
    if (validTransactionId) {
      urlParams.append('transaction_id', validTransactionId);
    }
    // Only append status if it's valid
    urlParams.append('status', 'success');
    
    const baseUrl = process.env.NEXT_PUBLIC_APP_URL || process.env.NEXT_PUBLIC_BASE_URL || 'http://localhost:3000';
    
    if (normalizedStatus === 'charged') {
      try {
        const redirectUrl = `${baseUrl}/payment/success?${urlParams.toString()}`;
        console.log('Redirecting to success:', redirectUrl);
        return NextResponse.redirect(redirectUrl);
      } catch (redirectError) {
        console.error('Error redirecting to success:', redirectError);
        return NextResponse.redirect(`${baseUrl}/payment/success`);
      }
    } else if (normalizedStatus === 'failed') {
      urlParams.set('status', 'failed');
      try {
        const redirectUrl = `${process.env.NEXT_PUBLIC_APP_URL}/payment/failure?${urlParams.toString()}`;
        console.log('Redirecting to failure:', redirectUrl);
        return NextResponse.redirect(redirectUrl);
      } catch (redirectError) {
        console.error('Error redirecting to failure:', redirectError);
        return NextResponse.redirect(`${process.env.NEXT_PUBLIC_APP_URL}/payment/failure`);
      }
    } else if (normalizedStatus === 'pending') {
      urlParams.set('status', 'pending');
      try {
        const redirectUrl = `${process.env.NEXT_PUBLIC_APP_URL}/payment/pending?${urlParams.toString()}`;
        console.log('Redirecting to pending:', redirectUrl);
        return NextResponse.redirect(redirectUrl);
      } catch (redirectError) {
        console.error('Error redirecting to pending:', redirectError);
        return NextResponse.redirect(`${process.env.NEXT_PUBLIC_APP_URL}/payment/pending`);
      }
    } else {
      urlParams.set('status', 'unknown');
      try {
        const redirectUrl = `${process.env.NEXT_PUBLIC_APP_URL}/payment/error?${urlParams.toString()}`;
        console.log('Redirecting to error:', redirectUrl);
        return NextResponse.redirect(redirectUrl);
      } catch (redirectError) {
        console.error('Error redirecting to error:', redirectError);
        return NextResponse.redirect(`${process.env.NEXT_PUBLIC_APP_URL}/payment/error`);
      }
    }

  } catch (error) {
    console.error('HDFC payment response GET processing error:', error);
    return NextResponse.redirect(`${process.env.NEXT_PUBLIC_APP_URL}/payment/error?message=processing_error`);
  }
} 