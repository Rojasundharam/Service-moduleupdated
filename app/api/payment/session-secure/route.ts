import { NextRequest, NextResponse } from 'next/server';
import { hdfcPaymentService } from '@/lib/hdfc-payment';
import { HDFCPaymentSession } from '@/lib/types/payment';
import { transactionTrackingService } from '@/lib/transaction-tracking';
import { createClient } from '@supabase/supabase-js';
import { cookies } from 'next/headers';

/**
 * SECURE Payment Session Creation
 * This endpoint ONLY uses authenticated user data and ignores any customer details from the client
 */
export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const { serviceId, serviceRequestId } = body;

    // Service ID is required
    if (!serviceId) {
      return NextResponse.json(
        { error: 'Service ID is required' },
        { status: 400 }
      );
    }

    const supabase = createClient(
      process.env.NEXT_PUBLIC_SUPABASE_URL!,
      process.env.SUPABASE_SERVICE_ROLE_KEY!
    );

    // STEP 1: Get authenticated user from session/auth token
    const cookieStore = cookies();
    const authToken = request.headers.get('authorization')?.replace('Bearer ', '');
    const sessionToken = cookieStore.get('session-token');
    
    let authenticatedUser: any = null;

    // Try auth token first (for API clients)
    if (authToken) {
      const { data: { user }, error } = await supabase.auth.getUser(authToken);
      if (user && !error) {
        authenticatedUser = user;
      }
    }

    // Try session token if no auth token
    if (!authenticatedUser && sessionToken) {
      const { data: session } = await supabase
        .from('sessions')
        .select('user_id, expires_at')
        .eq('token', sessionToken.value)
        .gte('expires_at', new Date().toISOString())
        .single();

      if (session) {
        const { data: user } = await supabase
          .from('auth.users')
          .select('*')
          .eq('id', session.user_id)
          .single();
        
        if (user) {
          authenticatedUser = user;
        }
      }
    }

    if (!authenticatedUser) {
      return NextResponse.json(
        { error: 'Authentication required. Please login to make payments.' },
        { status: 401 }
      );
    }

    // STEP 2: Get user profile data (source of truth for customer details)
    const { data: userProfile, error: profileError } = await supabase
      .from('profiles')
      .select('id, email, full_name, phone, verified_email, verified_phone')
      .eq('id', authenticatedUser.id)
      .single();

    if (profileError || !userProfile) {
      console.error('Profile fetch error:', profileError);
      return NextResponse.json(
        { error: 'User profile not found' },
        { status: 404 }
      );
    }

    // Ensure user has verified email
    if (!userProfile.verified_email) {
      return NextResponse.json(
        { error: 'Email verification required before making payments' },
        { status: 400 }
      );
    }

    // STEP 3: Validate service and get amount
    const { data: service, error: serviceError } = await supabase
      .from('services')
      .select('id, name, amount, currency, payment_method, status, requires_auth')
      .eq('id', serviceId)
      .eq('status', 'active')
      .single();

    if (serviceError || !service) {
      return NextResponse.json(
        { error: 'Invalid or inactive service' },
        { status: 400 }
      );
    }

    if (service.payment_method === 'free') {
      return NextResponse.json(
        { error: 'This service does not require payment' },
        { status: 400 }
      );
    }

    // STEP 4: If service request ID provided, validate ownership
    if (serviceRequestId) {
      const { data: serviceRequest, error: srError } = await supabase
        .from('service_requests')
        .select('id, user_id, service_id, status')
        .eq('id', serviceRequestId)
        .eq('user_id', authenticatedUser.id)
        .eq('service_id', serviceId)
        .single();

      if (srError || !serviceRequest) {
        console.error('Service request validation failed:', srError);
        return NextResponse.json(
          { error: 'Invalid service request or access denied' },
          { status: 403 }
        );
      }

      if (serviceRequest.status !== 'pending') {
        return NextResponse.json(
          { error: 'Service request is not in pending status' },
          { status: 400 }
        );
      }
    }

    // STEP 5: Use ONLY authenticated user data for payment
    const customerName = userProfile.full_name || 'Customer';
    const customerEmail = userProfile.email;
    const customerPhone = userProfile.phone || '+91 0000000000'; // Default if not provided
    const amount = service.amount;
    const description = `Payment for ${service.name}`;

    // Validate phone format
    if (!hdfcPaymentService.validatePhoneNumber(customerPhone)) {
      return NextResponse.json(
        { error: 'Please update your phone number in profile settings before making payment' },
        { status: 400 }
      );
    }

    // Generate secure order ID
    const orderId = hdfcPaymentService.generateOrderId();
    const customerId = hdfcPaymentService.generateCustomerId(customerEmail);
    
    // Parse customer name
    const { firstName, lastName } = hdfcPaymentService.parseCustomerName(customerName);

    // Get base URL
    const baseUrl = process.env.NEXT_PUBLIC_APP_URL || 
                   process.env.NEXT_PUBLIC_BASE_URL || 
                   'http://localhost:3000';

    // Prepare session data - ALL data comes from authenticated sources
    const sessionData: HDFCPaymentSession = {
      order_id: orderId,
      amount: amount.toString(),
      customer_id: customerId,
      customer_email: customerEmail,
      customer_phone: customerPhone,
      payment_page_client_id: process.env.HDFC_PAYMENT_PAGE_CLIENT_ID || process.env.HDFC_MERCHANT_ID!,
      return_url: `${baseUrl}/api/payment/response`,
      description: description,
      first_name: firstName,
      last_name: lastName
    };

    // Log secure transaction creation
    console.log('Creating secure payment session:', {
      orderId,
      userId: authenticatedUser.id,
      serviceId,
      amount,
      email: customerEmail,
      timestamp: new Date().toISOString()
    });

    // Create payment session via HDFC
    const result = await hdfcPaymentService.createPaymentSession(sessionData);

    // Map HDFC response
    const mappedResult = {
      ...result,
      session_id: result.id,
      redirect_url: result.payment_links?.web,
    };

    if (mappedResult && (mappedResult.session_id || mappedResult.payment_links)) {
      // Store transaction with security metadata
      await transactionTrackingService.createTransaction({
        orderId,
        hdfcOrderId: orderId,
        amount: amount,
        currency: 'INR',
        customerEmail: customerEmail,
        status: 'initiated',
        sessionData: mappedResult,
        serviceId: serviceId,
        securityFlags: {
          authenticatedPayment: true,
          userVerified: true,
          emailVerified: userProfile.verified_email,
          phoneVerified: userProfile.verified_phone || false,
          dataSource: 'authenticated_profile',
          userId: authenticatedUser.id,
          serviceRequestId: serviceRequestId || null,
          ipAddress: request.headers.get('x-forwarded-for') || 'unknown'
        }
      });

      // Log security event for audit
      await transactionTrackingService.logSecurityEvent({
        eventType: 'secure_payment_initiated',
        severity: 'low',
        description: 'Secure payment session created with authenticated user data',
        orderId,
        eventData: {
          userId: authenticatedUser.id,
          serviceId,
          amount,
          dataSource: 'authenticated_profile'
        }
      });

      return NextResponse.json({
        success: true,
        session: mappedResult,
        order_id: orderId,
        amount: amount,
        // Return sanitized user info for UI display
        customer: {
          name: customerName,
          email: customerEmail,
          phone: customerPhone.replace(/\d(?=\d{4})/g, '*') // Mask phone for privacy
        }
      });
    } else {
      throw new Error('Failed to create payment session');
    }

  } catch (error) {
    console.error('Secure payment session error:', error);
    
    // Log security event for failures
    await transactionTrackingService.logSecurityEvent({
      eventType: 'secure_payment_failed',
      severity: 'medium',
      description: 'Failed to create secure payment session',
      eventData: {
        error: error instanceof Error ? error.message : 'Unknown error',
        timestamp: new Date().toISOString()
      }
    });

    return NextResponse.json(
      { 
        error: 'Failed to create payment session',
        message: error instanceof Error ? error.message : 'Unknown error'
      },
      { status: 500 }
    );
  }
}