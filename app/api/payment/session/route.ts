import { NextRequest, NextResponse } from 'next/server';
import { hdfcPaymentService } from '@/lib/hdfc-payment';
import { HDFCPaymentSession } from '@/lib/types/payment';
import { transactionTrackingService } from '@/lib/transaction-tracking';
import { createClient } from '@supabase/supabase-js';

export async function POST(request: NextRequest) {
  let body: any = {};
  
  try {
    body = await request.json();
    const { amount, customerName, customerEmail, customerPhone, description, serviceId } = body;

    // Validate required fields
    if (!amount || !customerName || !customerEmail || !customerPhone) {
      return NextResponse.json(
        { error: 'Missing required fields: amount, customerName, customerEmail, customerPhone' },
        { status: 400 }
      );
    }

    // CRITICAL SECURITY FIX: Server-side amount validation
    let validatedAmount = amount;
    let actualServiceName = description;
    
    // If this is a service payment, validate against database
    if (serviceId) {
      const supabase = createClient(
        process.env.NEXT_PUBLIC_SUPABASE_URL!,
        process.env.SUPABASE_SERVICE_ROLE_KEY!
      );

      const { data: service, error: serviceError } = await supabase
        .from('services')
        .select('id, name, amount, currency, payment_method, status')
        .eq('id', serviceId)
        .eq('status', 'active')
        .single();

      if (serviceError || !service) {
        console.error('Service validation error:', serviceError);
        return NextResponse.json(
          { error: 'Invalid service ID or service not found' },
          { status: 400 }
        );
      }

      // Validate service is payable
      if (service.payment_method === 'free') {
        return NextResponse.json(
          { error: 'This service does not require payment' },
          { status: 400 }
        );
      }

      // CRITICAL: Validate amount matches service price exactly
      const serviceAmount = service.amount || 0;
      if (Math.abs(parseFloat(amount) - serviceAmount) > 0.01) {
        // Log security violation
        console.error('SECURITY ALERT: Payment amount manipulation detected', {
          serviceId,
          serviceName: service.name,
          expectedAmount: serviceAmount,
          requestedAmount: amount,
          customerEmail,
          clientIP: request.headers.get('x-forwarded-for') || 'unknown',
          userAgent: request.headers.get('user-agent') || 'unknown',
          timestamp: new Date().toISOString()
        });

        return NextResponse.json(
          { 
            error: 'Payment amount does not match service price. Security violation logged.',
            expectedAmount: serviceAmount,
            requestedAmount: amount
          },
          { status: 400 }
        );
      }

      // Use validated amount and service name
      validatedAmount = serviceAmount;
      actualServiceName = `Payment for ${service.name}`;
    }

    // Validate amount
    if (isNaN(validatedAmount) || validatedAmount <= 0) {
      return NextResponse.json(
        { error: 'Invalid amount. Must be a positive number.' },
        { status: 400 }
      );
    }

    // Validate email
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!emailRegex.test(customerEmail)) {
      return NextResponse.json(
        { error: 'Invalid email format.' },
        { status: 400 }
      );
    }

    // Validate phone number
    if (!hdfcPaymentService.validatePhoneNumber(customerPhone)) {
      return NextResponse.json(
        { error: 'Invalid phone number. Must be a valid Indian mobile number.' },
        { status: 400 }
      );
    }

    // Generate IDs
    const orderId = hdfcPaymentService.generateOrderId();
    const customerId = hdfcPaymentService.generateCustomerId(customerEmail);
    
    // Parse customer name
    const { firstName, lastName } = hdfcPaymentService.parseCustomerName(customerName);

    // FIX: Get consistent base URL with fallbacks
    const baseUrl = process.env.NEXT_PUBLIC_APP_URL || 
                   process.env.NEXT_PUBLIC_BASE_URL || 
                   'http://localhost:3000';

    console.log('Environment check:', {
      NEXT_PUBLIC_APP_URL: process.env.NEXT_PUBLIC_APP_URL,
      NEXT_PUBLIC_BASE_URL: process.env.NEXT_PUBLIC_BASE_URL,
      resolvedBaseUrl: baseUrl
    });

    // Prepare session data with validated amount
    const sessionData: HDFCPaymentSession = {
      order_id: orderId,
      amount: validatedAmount.toString(), // HDFC expects string amount
      customer_id: customerId,
      customer_email: customerEmail,
      customer_phone: customerPhone,
      payment_page_client_id: process.env.HDFC_PAYMENT_PAGE_CLIENT_ID || process.env.HDFC_MERCHANT_ID!,
              return_url: `${baseUrl}/api/payment/response`,
      description: actualServiceName,
      first_name: firstName,
      last_name: lastName
    };

    // Log transaction creation for audit trail
    console.log('Creating payment session with validated data:', {
      orderId,
      amount: validatedAmount,
      originalAmount: amount,
      serviceId: serviceId || 'none',
      customerEmail,
      description: actualServiceName
    });

    // Create payment session via HDFC
    const result = await hdfcPaymentService.createPaymentSession(sessionData);

    // Map HDFC response to expected format
    const mappedResult = {
      ...result,
      session_id: result.id, // Map 'id' to 'session_id'
      redirect_url: result.payment_links?.web, // Map payment link
    };

    console.log('HDFC Session Response:', result);
    console.log('Mapped Response:', mappedResult);

    if (mappedResult && (mappedResult.session_id || mappedResult.payment_links || mappedResult.redirect_url)) {
      // Store transaction details for validation
      await transactionTrackingService.createTransaction({
        orderId,
        hdfcOrderId: orderId,
        amount: validatedAmount, // Store validated amount
        currency: 'INR',
        customerEmail,
        status: 'initiated',
        sessionData: mappedResult,
        serviceId: serviceId || null,
        securityFlags: {
          amountValidated: true,
          serviceVerified: !!serviceId,
          ipAddress: request.headers.get('x-forwarded-for') || 'unknown'
        }
      });

      return NextResponse.json({
        success: true,
        session: mappedResult,
        order_id: orderId,
        amount: validatedAmount // Return validated amount
      });
    } else {
      throw new Error('Failed to create payment session - invalid response from HDFC');
    }

  } catch (error) {
    console.error('Payment session creation error:', error);
    
    // Log security-related errors
    if (error instanceof Error && error.message.includes('amount')) {
      console.error('SECURITY ALERT: Potential payment manipulation attempt', {
        body,
        error: error.message,
        clientIP: request.headers.get('x-forwarded-for') || 'unknown',
        userAgent: request.headers.get('user-agent') || 'unknown',
        timestamp: new Date().toISOString()
      });
    }

    // Enhanced error response with debugging info for HDFC issues
    let errorMessage = error instanceof Error ? error.message : 'Unknown error';
    let debugInfo = {};

    if (errorMessage.includes('HDFC API Error: 404')) {
      errorMessage = 'Payment gateway configuration error. Please contact support.';
      debugInfo = {
        hdfcEndpoint: 'HDFC API endpoint returned 404',
        suggestion: 'Check HDFC environment configuration'
      };
    } else if (errorMessage.includes('Missing HDFC configuration')) {
      errorMessage = 'Payment system not properly configured. Please contact support.';
      debugInfo = {
        configIssue: 'HDFC environment variables missing',
        suggestion: 'Verify HDFC_API_KEY, HDFC_MERCHANT_ID, HDFC_RESPONSE_KEY'
      };
    } else if (errorMessage.includes('undefined')) {
      errorMessage = 'Application configuration error. Please contact support.';
      debugInfo = {
        urlIssue: 'Base URL configuration missing',
        suggestion: 'Set NEXT_PUBLIC_APP_URL or NEXT_PUBLIC_BASE_URL'
      };
    }

    return NextResponse.json(
      { 
        error: 'Failed to create payment session',
        message: errorMessage,
        debug: process.env.NODE_ENV === 'development' ? debugInfo : undefined
      },
      { status: 500 }
    );
  }
} 