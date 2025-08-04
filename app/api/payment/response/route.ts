import { NextRequest, NextResponse } from 'next/server';
import { redirect } from 'next/navigation';
import { hdfcPaymentService } from '@/lib/hdfc-payment';
import { HDFCPaymentResponse } from '@/lib/types/payment';
import { transactionTrackingService } from '@/lib/transaction-tracking';
<<<<<<< HEAD
import { createClient } from '@supabase/supabase-js';

export async function POST(request: NextRequest) {
  try {
    // Get consistent base URL with fallbacks
    const baseUrl = process.env.NEXT_PUBLIC_APP_URL || process.env.NEXT_PUBLIC_BASE_URL || 'http://localhost:3000';
    
=======

export async function POST(request: NextRequest) {
  try {
>>>>>>> 30fcdd3a1db3c6f39a8e5fcf6919cd8f42087813
    // HDFC sends form data, not JSON
    const formData = await request.formData();
    const body: Record<string, string> = {};
    
    // Convert FormData to string object
    formData.forEach((value, key) => {
      body[key] = value.toString();
    });
    
    console.log('HDFC Payment response received:', body);

    // Get client information for audit trail
    const clientIP = request.headers.get('x-forwarded-for') || request.headers.get('x-real-ip') || 'unknown';
    const userAgent = request.headers.get('user-agent') || 'unknown';
    const requestHeaders = Object.fromEntries(request.headers.entries());

    // CRITICAL SECURITY FIX: Replay Attack Protection
    // Check if this exact transaction has already been processed
    const existingTransaction = await transactionTrackingService.checkTransactionExists({
      orderId: body.order_id,
      hdfcOrderId: body.order_id,
      signature: body.signature
    });

    if (existingTransaction) {
<<<<<<< HEAD
      console.error('SECURITY ALERT: Replay attack detected', {
        orderId: body.order_id,
        existingTransactionId: existingTransaction.id,
        clientIP,
        userAgent,
        timestamp: new Date().toISOString()
      });

      return NextResponse.json(
        { 
          error: 'Transaction already processed. Replay attack detected.',
          transactionId: existingTransaction.id
        },
        { status: 409 }
      );
    }

    // CRITICAL SECURITY FIX: Amount Verification
    // Retrieve the original transaction details and verify the amount
    const supabase = createClient(
      process.env.NEXT_PUBLIC_SUPABASE_URL!,
      process.env.SUPABASE_SERVICE_ROLE_KEY!
    );

    // Get transaction details from our database
    const { data: originalTransaction, error: transactionError } = await supabase
      .from('transaction_details')
      .select('*')
      .eq('order_id', body.order_id)
      .single();

    if (transactionError || !originalTransaction) {
      console.error('SECURITY ALERT: Transaction not found in database', {
        orderId: body.order_id,
        error: transactionError?.message,
        clientIP,
        userAgent
      });

      return NextResponse.json(
        { error: 'Transaction not found. Invalid payment attempt.' },
        { status: 400 }
      );
    }

    // Verify amount matches original transaction
    const paymentAmount = parseFloat(body.amount || '0');
    const originalAmount = originalTransaction.amount;
    
    if (Math.abs(paymentAmount - originalAmount) > 0.01) {
      console.error('SECURITY ALERT: Payment amount manipulation detected', {
        orderId: body.order_id,
        originalAmount,
        paymentAmount,
        difference: Math.abs(paymentAmount - originalAmount),
        serviceId: originalTransaction.service_id,
        clientIP,
        userAgent,
        timestamp: new Date().toISOString()
      });

      // Log security violation
      await transactionTrackingService.logSecurityEvent({
        eventType: 'amount_manipulation',
        severity: 'critical',
        description: `Payment amount manipulation detected. Original: ${originalAmount}, Payment: ${paymentAmount}`,
        orderId: body.order_id,
        eventData: {
          originalAmount,
          paymentAmount,
          difference: Math.abs(paymentAmount - originalAmount),
          clientIP,
          userAgent,
          serviceId: originalTransaction.service_id
        }
      });

      return NextResponse.json(
        { 
          error: 'Payment amount does not match original transaction. Security violation logged.',
          expectedAmount: originalAmount,
          receivedAmount: paymentAmount
        },
        { status: 400 }
      );
    }

    // Additional verification for service payments
    if (originalTransaction.service_id) {
      const { data: service, error: serviceError } = await supabase
        .from('services')
        .select('id, name, amount, status')
        .eq('id', originalTransaction.service_id)
        .single();

      if (serviceError || !service) {
        console.error('SECURITY ALERT: Service validation failed during payment', {
          orderId: body.order_id,
          serviceId: originalTransaction.service_id,
          error: serviceError?.message
        });

        return NextResponse.json(
          { error: 'Service validation failed. Invalid payment.' },
          { status: 400 }
        );
      }

      // Verify payment amount matches service amount
      if (Math.abs(paymentAmount - (service.amount || 0)) > 0.01) {
        console.error('SECURITY ALERT: Service amount manipulation detected', {
          orderId: body.order_id,
          serviceId: service.id,
          serviceName: service.name,
          serviceAmount: service.amount,
          paymentAmount,
          clientIP,
          userAgent
        });

        return NextResponse.json(
          { 
            error: 'Payment amount does not match service price. Security violation logged.',
            serviceAmount: service.amount,
            paymentAmount
          },
          { status: 400 }
        );
      }
    }

    // Create proper HDFCPaymentResponse object
    const response: HDFCPaymentResponse = {
      order_id: body.order_id,
      status: (body.status || body.order_status || 'PENDING') as 'CHARGED' | 'FAILED' | 'PENDING',
      signature: body.signature,
      transaction_id: body.transaction_id,
      amount: body.amount,
      payment_method: body.payment_method,
      bank_ref_no: body.bank_ref_no,
      merchant_id: body.merchant_id,
      signature_algorithm: body.signature_algorithm,
      gateway_transaction_id: body.gateway_transaction_id,
      payment_gateway: body.payment_gateway,
      response_code: body.response_code,
      response_message: body.response_message,
      created_at: body.created_at
    };

    // Verify HDFC signature for authenticity
    const isValidSignature = hdfcPaymentService.verifySignature(body);
    
    if (!isValidSignature) {
      console.error('SECURITY ALERT: Invalid payment signature detected', {
        orderId: body.order_id,
        clientIP,
        userAgent,
        timestamp: new Date().toISOString()
      });

      await transactionTrackingService.logSecurityEvent({
        eventType: 'invalid_signature',
        severity: 'critical',
        description: 'Invalid HDFC payment signature detected',
        orderId: body.order_id,
        eventData: { clientIP, userAgent, signature: body.signature }
      });

      return NextResponse.json(
        { error: 'Invalid payment signature. Transaction rejected.' },
        { status: 400 }
      );
    }
    
    // Record transaction response with security details
    const transactionId = await transactionTrackingService.recordTransactionResponse({
      orderId: body.order_id,
      transactionId: body.transaction_id || body.order_id,
      status: response.status,
      hdfcResponse: response,
      formData: body,
      signatureData: {
        signature: body.signature,
        verified: isValidSignature,
        algorithm: body.signature_algorithm || 'HMAC-SHA256'
      },
      ipAddress: clientIP,
      userAgent: userAgent
    });

    console.log('Payment transaction recorded successfully:', {
      orderId: body.order_id,
      status: response.status,
      amount: paymentAmount,
      transactionId
    });

    if (response.status === 'CHARGED') {
      // Payment successful - log success audit
      await transactionTrackingService.logSecurityEvent({
        eventType: 'payment_success',
        severity: 'low',
        description: 'Payment completed successfully with all security checks passed',
        orderId: body.order_id,
        eventData: {
          amount: paymentAmount,
          clientIP,
          userAgent,
          serviceId: originalTransaction.service_id
        }
      });

      // Redirect to success page
      return NextResponse.redirect(
        `${baseUrl}/payment/success?order_id=${body.order_id}&amount=${paymentAmount}&verified=true`,
        { status: 302 }
      );
    } else if (response.status === 'FAILED') {
      // Payment failed
      console.log('Payment failed:', {
        orderId: body.order_id,
        status: response.status,
        reason: body.error_message || body.response_message || 'Unknown'
      });

      return NextResponse.redirect(
        `${baseUrl}/payment/failure?order_id=${body.order_id}&reason=${encodeURIComponent(body.error_message || body.response_message || 'Payment failed')}`,
        { status: 302 }
      );
    } else {
      // Unknown status or PENDING
      console.warn('Payment status:', {
        orderId: body.order_id,
        status: response.status
      });

      return NextResponse.redirect(
        `${baseUrl}/payment/error?order_id=${body.order_id}&message=${encodeURIComponent('Payment status: ' + response.status)}`,
        { status: 302 }
      );
    }

  } catch (error) {
    console.error('Payment response processing error:', error);
    
    // Extract order_id from formData for error logging
    let orderId = 'unknown';
    try {
      const formData = await request.formData();
      orderId = formData.get('order_id')?.toString() || 'unknown';
    } catch (formError) {
      console.warn('Could not extract order_id for error logging:', formError);
    }
    
    // Log security-related errors
    try {
      await transactionTrackingService.logSecurityEvent({
        eventType: 'payment_processing_error',
        severity: 'high',
        description: `Payment response processing failed: ${error instanceof Error ? error.message : 'Unknown error'}`,
        orderId,
        eventData: {
          error: error instanceof Error ? error.message : 'Unknown error',
          clientIP: request.headers.get('x-forwarded-for') || 'unknown',
          userAgent: request.headers.get('user-agent') || 'unknown'
        }
      });
    } catch (logError) {
      console.warn('Failed to log security event:', logError);
    }

    return NextResponse.json(
      {
        error: 'Payment processing failed',
        message: error instanceof Error ? error.message : 'Unknown error occurred'
      },
      { status: 500 }
    );
=======
      console.error('REPLAY ATTACK DETECTED:', {
        order_id: body.order_id,
        signature: body.signature,
        existing_transaction_id: existingTransaction.id,
        client_ip: clientIP,
        user_agent: userAgent
      });

      // Log security event for replay attack attempt
      try {
        await transactionTrackingService.logSecurityEvent({
          eventType: 'replay_attack_detected',
          severity: 'critical',
          description: `Replay attack detected - duplicate transaction attempt for order ${body.order_id}`,
          orderId: body.order_id,
          vulnerabilityType: 'replay_attack',
          eventData: {
            existing_transaction_id: existingTransaction.id,
            signature: body.signature,
            ip_address: clientIP,
            user_agent: userAgent,
            request_headers: requestHeaders,
            timestamp: new Date().toISOString()
          }
        });
      } catch (logError) {
        console.warn('Security event logging failed (continuing):', logError);
      }

      // Return security error page for replay attack
      const securityErrorHtml = `
        <!DOCTYPE html>
        <html>
        <head>
          <title>Security Error - Duplicate Transaction</title>
          <meta http-equiv="refresh" content="3;url=${process.env.NEXT_PUBLIC_APP_URL}/payment/error?message=duplicate_transaction">
        </head>
        <body>
          <h1>Security Error</h1>
          <p>Duplicate transaction detected. This payment has already been processed.</p>
          <p>If you believe this is an error, please contact support.</p>
        </body>
        </html>
      `;
      
      return new Response(securityErrorHtml, {
        status: 409, // Conflict - duplicate transaction
        headers: { 'Content-Type': 'text/html' }
      });
    }

    // CRITICAL FIX: Handle both HDFC documentation formats
    // According to HDFC docs: uses "transaction_id" and "order_status"
    // But actual API might use different field names, so we check both
    // If no transaction_id is provided, use order_id as transaction reference
    const transactionId = body.transaction_id || body.txn_id || body.order_id; // Fallback to order_id
    const orderStatus = body.order_status || body.status;     // Docs use "order_status"
    
    console.log('HDFC Response Field Mapping:', { 
      received_fields: Object.keys(body),
      transaction_id: body.transaction_id,
      txn_id: body.txn_id,
      order_status: body.order_status,
      status: body.status,
      extracted_transaction_id: transactionId,
      extracted_status: orderStatus
    });

    // Verify signature using HDFC's algorithm
    const isSignatureValid = hdfcPaymentService.verifySignature(body);
    
    // Record transaction response in database (with graceful error handling)
    let dbTransactionId: string | null = null;
    try {
      dbTransactionId = await transactionTrackingService.recordTransactionResponse({
        orderId: body.order_id,
        transactionId: transactionId,
        status: orderStatus?.toUpperCase(), // Normalize to uppercase
        hdfcResponse: body,
        formData: body,
        signatureData: {
          signature: body.signature,
          verified: isSignatureValid,
          algorithm: body.signature_algorithm || 'HMAC-SHA256'
        },
        ipAddress: clientIP,
        userAgent: userAgent
      });
      console.log('Transaction recorded in database:', dbTransactionId);
    } catch (trackingError) {
      console.warn('Transaction tracking failed (continuing with payment processing):', trackingError);
      // Continue processing even if tracking fails
    }

    if (!isSignatureValid) {
      console.error('Invalid HDFC signature received:', {
        order_id: body.order_id,
        received_signature: body.signature,
        transaction_id: transactionId
      });
      
      // Log security event for signature verification failure (with graceful error handling)
      try {
        await transactionTrackingService.logSecurityEvent({
          eventType: 'signature_verification_failure',
          severity: 'high',
          description: `HDFC signature verification failed for order ${body.order_id}`,
          orderId: body.order_id,
          vulnerabilityType: 'signature_mismatch',
          eventData: {
            received_signature: body.signature,
            order_id: body.order_id,
            status: orderStatus,
            transaction_id: transactionId,
            ip_address: clientIP,
            user_agent: userAgent,
            request_headers: requestHeaders
          }
        });
      } catch (logError) {
        console.warn('Security event logging failed (continuing):', logError);
      }

      // Return error page for invalid signature
      const errorHtml = `
        <!DOCTYPE html>
        <html>
        <head>
          <title>Payment Security Error</title>
          <meta http-equiv="refresh" content="3;url=${process.env.NEXT_PUBLIC_APP_URL}/payment/error?message=signature_verification_failed">
        </head>
        <body>
          <h1>Security Error</h1>
          <p>Payment verification failed. Redirecting...</p>
        </body>
        </html>
      `;
      
      return new Response(errorHtml, {
        status: 400,
        headers: { 'Content-Type': 'text/html' }
      });
    }

    // Handle different payment statuses
    // HDFC documentation shows lowercase status values: "charged", "failed", "pending"
    // But we also handle uppercase versions for compatibility
    let redirectUrl: string;
    const normalizedStatus = orderStatus?.toLowerCase();
    
    if (normalizedStatus === 'charged') {
      // Payment successful
      try {
        await transactionTrackingService.logSecurityEvent({
          eventType: 'payment_success',
          severity: 'low',
          description: `Payment completed successfully for order ${body.order_id}`,
          orderId: body.order_id,
          eventData: {
            transaction_id: transactionId,
            amount: body.amount,
            payment_method: body.payment_method,
            status: orderStatus
          }
        });
      } catch (logError) {
        console.warn('Security event logging failed (continuing):', logError);
      }

      // Update session response in tracking (with graceful error handling)
      try {
        await transactionTrackingService.updateSessionResponse(body.order_id, {
          status: 'CHARGED',
          transaction_id: transactionId,
          payment_response: body
        });
      } catch (updateError) {
        console.warn('Session response update failed (continuing):', updateError);
      }

      redirectUrl = `${hdfcPaymentService.getSuccessUrl()}?order_id=${body.order_id}&transaction_id=${transactionId}&status=success`;
      console.log('Payment successful:', { order_id: body.order_id, transaction_id: transactionId });
      
    } else if (normalizedStatus === 'failed') {
      // Payment failed
      try {
        await transactionTrackingService.logSecurityEvent({
          eventType: 'payment_failure',
          severity: 'medium',
          description: `Payment failed for order ${body.order_id}: ${body.failure_reason || 'Unknown reason'}`,
          orderId: body.order_id,
          eventData: {
            transaction_id: transactionId,
            failure_reason: body.failure_reason,
            error_code: body.error_code,
            status: orderStatus
          }
        });
      } catch (logError) {
        console.warn('Security event logging failed (continuing):', logError);
      }

      redirectUrl = `${process.env.NEXT_PUBLIC_APP_URL || hdfcPaymentService.getSuccessUrl().replace('/payment/success', '')}/payment/failure?order_id=${body.order_id}&transaction_id=${transactionId}&status=failed&reason=${encodeURIComponent(body.failure_reason || 'Payment failed')}`;
      console.log('Payment failed:', { 
        order_id: body.order_id, 
        transaction_id: transactionId,
        reason: body.failure_reason 
      });
      
    } else if (normalizedStatus === 'pending') {
      // Payment pending
      try {
        await transactionTrackingService.logSecurityEvent({
          eventType: 'payment_processing',
          severity: 'low',
          description: `Payment processing initiated for order ${body.order_id}`,
          orderId: body.order_id,
          eventData: {
            transaction_id: transactionId,
            status: orderStatus
          }
        });
      } catch (logError) {
        console.warn('Security event logging failed (continuing):', logError);
      }

      redirectUrl = `${process.env.NEXT_PUBLIC_APP_URL}/payment/pending?order_id=${body.order_id}&transaction_id=${transactionId}&status=pending`;
      console.log('Payment pending:', { order_id: body.order_id, transaction_id: transactionId });
      
    } else {
      // Unknown status
      console.warn('Unknown payment status received:', orderStatus);
      redirectUrl = `${process.env.NEXT_PUBLIC_APP_URL}/payment/error?order_id=${body.order_id}&transaction_id=${transactionId}&status=unknown&message=${encodeURIComponent('Unknown payment status: ' + orderStatus)}`;
    }

    // Return HTML redirect response (required by HDFC)
    const redirectHtml = `
      <!DOCTYPE html>
      <html>
      <head>
        <title>Processing Payment</title>
        <meta http-equiv="refresh" content="0;url=${redirectUrl}">
      </head>
      <body>
        <h1>Processing Payment</h1>
        <p>Please wait while we redirect you...</p>
        <script>
          window.location.href = '${redirectUrl}';
        </script>
      </body>
      </html>
    `;

    return new Response(redirectHtml, {
      status: 200,
      headers: { 'Content-Type': 'text/html' }
    });

  } catch (error) {
    console.error('HDFC payment response processing error:', error);
    
    const errorHtml = `
      <!DOCTYPE html>
      <html>
      <head>
        <title>Payment Error</title>
        <meta http-equiv="refresh" content="3;url=${process.env.NEXT_PUBLIC_APP_URL}/payment/error?message=processing_error">
      </head>
      <body>
        <h1>Payment Processing Error</h1>
        <p>An error occurred while processing your payment. Redirecting...</p>
      </body>
      </html>
    `;
    
    return new Response(errorHtml, {
      status: 500,
      headers: { 'Content-Type': 'text/html' }
    });
>>>>>>> 30fcdd3a1db3c6f39a8e5fcf6919cd8f42087813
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
    const transactionId = body.transaction_id || body.txn_id;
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
      return redirect(`${process.env.NEXT_PUBLIC_APP_URL}/payment/error?message=signature_verification_failed`);
    }

    // Handle different statuses (using lowercase as per HDFC docs)
    const normalizedStatus = orderStatus?.toLowerCase();
    
    if (normalizedStatus === 'charged') {
      return redirect(`${hdfcPaymentService.getSuccessUrl()}?order_id=${body.order_id}&transaction_id=${transactionId}&status=success`);
    } else if (normalizedStatus === 'failed') {
      return redirect(`${process.env.NEXT_PUBLIC_APP_URL}/payment/failure?order_id=${body.order_id}&transaction_id=${transactionId}&status=failed`);
    } else if (normalizedStatus === 'pending') {
      return redirect(`${process.env.NEXT_PUBLIC_APP_URL}/payment/pending?order_id=${body.order_id}&transaction_id=${transactionId}&status=pending`);
    } else {
      return redirect(`${process.env.NEXT_PUBLIC_APP_URL}/payment/error?order_id=${body.order_id}&transaction_id=${transactionId}&status=unknown`);
    }

  } catch (error) {
    console.error('HDFC payment response GET processing error:', error);
    return redirect(`${process.env.NEXT_PUBLIC_APP_URL}/payment/error?message=processing_error`);
  }
} 