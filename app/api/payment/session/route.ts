import { NextRequest, NextResponse } from 'next/server';
import { hdfcPaymentService } from '@/lib/hdfc-payment';
import { HDFCPaymentSession } from '@/lib/types/payment';
import { transactionTrackingService } from '@/lib/transaction-tracking';
import { createClient } from '@supabase/supabase-js';
import { cookies } from 'next/headers';

export async function POST(request: NextRequest) {
  let body: any = {};
  
  try {
    body = await request.json();
    const { amount, customerName, customerEmail, customerPhone, description, serviceId, userId } = body;

    // Validate required fields
    if (!amount || !customerName || !customerEmail || !customerPhone) {
      return NextResponse.json(
        { error: 'Missing required fields: amount, customerName, customerEmail, customerPhone' },
        { status: 400 }
      );
    }

    const supabase = createClient(
      process.env.NEXT_PUBLIC_SUPABASE_URL!,
      process.env.SUPABASE_SERVICE_ROLE_KEY!
    );

    // CRITICAL SECURITY: Get authenticated user from session
    const cookieStore = cookies();
    const sessionToken = cookieStore.get('session-token');
    
    let authenticatedUserId = userId;
    let authenticatedUserData: any = null;

    // Try to get user from session first
    if (sessionToken) {
      try {
        const { data: session } = await supabase
          .from('sessions')
          .select('user_id, user_email, expires_at')
          .eq('token', sessionToken.value)
          .single();

        if (session && new Date(session.expires_at) > new Date()) {
          authenticatedUserId = session.user_id;
          
          // Get user profile data
          const { data: profile } = await supabase
            .from('profiles')
            .select('id, email, full_name, phone')
            .eq('id', session.user_id)
            .single();
            
          if (profile) {
            authenticatedUserData = profile;
          }
        }
      } catch (error) {
        console.error('Session validation error:', error);
      }
    }

    // CRITICAL SECURITY: Validate customer details against authenticated user
    if (authenticatedUserId && authenticatedUserData) {
      // Use authenticated user data as the source of truth
      const userData = authenticatedUserData;

      // Validate email matches authenticated user
      if (userData.email && customerEmail.toLowerCase() !== userData.email.toLowerCase()) {
        console.error('SECURITY ALERT: Email mismatch detected', {
          providedEmail: customerEmail,
          authenticatedEmail: userData.email,
          userId,
          clientIP: request.headers.get('x-forwarded-for') || 'unknown',
          timestamp: new Date().toISOString()
        });

        await transactionTrackingService.logSecurityEvent({
          eventType: 'customer_email_manipulation',
          severity: 'critical',
          description: 'Customer email does not match authenticated user',
          eventData: {
            providedEmail: customerEmail,
            authenticatedEmail: userData.email,
            userId
          }
        });

        return NextResponse.json(
          { error: 'Customer email must match authenticated user' },
          { status: 400 }
        );
      }

      // Validate name if available in profile
      if (userData.full_name && customerName.toLowerCase() !== userData.full_name.toLowerCase()) {
        console.warn('Name mismatch detected', {
          providedName: customerName,
          profileName: userData.full_name
        });
        // Log but allow - names can have variations
      }

      // Validate phone if available
      if (userData.phone) {
        const normalizedProvidedPhone = customerPhone.replace(/[\s\-\+]/g, '');
        const normalizedUserPhone = userData.phone.replace(/[\s\-\+]/g, '');
        
        if (!normalizedProvidedPhone.endsWith(normalizedUserPhone) && 
            !normalizedUserPhone.endsWith(normalizedProvidedPhone)) {
          console.error('SECURITY ALERT: Phone mismatch detected', {
            providedPhone: customerPhone,
            authenticatedPhone: userData.phone,
            userId
          });

          await transactionTrackingService.logSecurityEvent({
            eventType: 'customer_phone_manipulation',
            severity: 'high',
            description: 'Customer phone does not match authenticated user',
            eventData: {
              providedPhone: customerPhone,
              authenticatedPhone: userData.phone,
              userId
            }
          });

          return NextResponse.json(
            { error: 'Customer phone must match authenticated user' },
            { status: 400 }
          );
        }
      }
    } else {
      // If no userId provided, check if this is a service that requires authentication
      if (serviceId) {
        const { data: service } = await supabase
          .from('services')
          .select('requires_auth')
          .eq('id', serviceId)
          .single();

        if (service?.requires_auth) {
          return NextResponse.json(
            { error: 'Authentication required for this service' },
            { status: 401 }
          );
        }
      }
    }

    // CRITICAL SECURITY FIX: Server-side amount validation
    let validatedAmount = amount;
    let actualServiceName = description;
    
    // If this is a service payment, validate against database
    if (serviceId) {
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

      // CRITICAL: Validate customer details against service request if exists
      const { data: serviceRequest } = await supabase
        .from('service_requests')
        .select('user_id, email, full_name, phone_number, status')
        .eq('service_id', serviceId)
        .eq('status', 'pending')
        .order('created_at', { ascending: false })
        .limit(1)
        .single();

      if (serviceRequest) {
        // Validate email matches service request
        if (serviceRequest.email && customerEmail.toLowerCase() !== serviceRequest.email.toLowerCase()) {
          console.error('SECURITY ALERT: Email manipulation in service request payment', {
            serviceId,
            providedEmail: customerEmail,
            serviceRequestEmail: serviceRequest.email,
            clientIP: request.headers.get('x-forwarded-for') || 'unknown',
            timestamp: new Date().toISOString()
          });

          await transactionTrackingService.logSecurityEvent({
            eventType: 'service_request_email_manipulation',
            severity: 'critical',
            description: 'Email does not match service request',
            eventData: {
              serviceId,
              providedEmail: customerEmail,
              serviceRequestEmail: serviceRequest.email
            }
          });

          return NextResponse.json(
            { error: 'Customer email must match service request' },
            { status: 400 }
          );
        }

        // Use service request details as source of truth
        console.log('Using service request details for payment:', {
          serviceId,
          email: serviceRequest.email,
          name: serviceRequest.full_name
        });
      }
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