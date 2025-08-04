import { NextRequest, NextResponse } from 'next/server';
import { createClient } from '@supabase/supabase-js';

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const { selectedServiceId, userId, notes, orderId } = body;

    // Validate required fields
    if (!selectedServiceId || !userId || !orderId) {
      return NextResponse.json(
        { error: 'Missing required fields: selectedServiceId, userId, orderId' },
        { status: 400 }
      );
    }

    console.log('Creating service request after payment:', {
      selectedServiceId,
      userId,
      orderId
    });

    // Create server-side Supabase client with service role (bypasses RLS)
    const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
    const supabaseServiceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
    
    if (!supabaseUrl || !supabaseServiceKey) {
      console.error('Missing Supabase environment variables');
      throw new Error('Supabase configuration is missing');
    }
    
    const supabase = createClient(supabaseUrl, supabaseServiceKey);

    // Check if a service request already exists for this order ID
    const { data: existingRequest, error: checkError } = await supabase
      .from('service_requests')
      .select('id')
      .eq('notes', `Payment Order: ${orderId}`)
      .single();

    if (existingRequest) {
      console.log('Service request already exists for order:', orderId);
      return NextResponse.json({
        success: true,
        serviceRequest: existingRequest,
        message: 'Service request already created for this payment'
      });
    }

    console.log('Attempting to create service request with RPC function...');
    
    // Prepare notes with order ID
    const requestNotes = notes ? `${notes}\nPayment Order: ${orderId}` : `Payment Order: ${orderId}`;

    // Use the system function to create service request (bypasses RLS)
    const { data: requestId, error: functionError } = await supabase
      .rpc('create_service_request_system', {
        p_service_id: selectedServiceId,
        p_requester_id: userId,
        p_status: 'pending',
        p_level: 1
      });

    if (functionError) {
      console.error('Service request function error:', functionError);
      
      // Try fallback method - direct insert
      console.log('RPC function failed, trying direct insert...');
      
      const { data: directInsertData, error: directInsertError } = await supabase
        .from('service_requests')
        .insert({
          service_id: selectedServiceId,
          requester_id: userId,
          status: 'pending',
          level: 1,
          notes: requestNotes,
          created_at: new Date().toISOString()
        })
        .select()
        .single();
        
      if (directInsertError) {
        console.error('Direct insert also failed:', directInsertError);
        throw new Error(`Error creating service request: ${functionError.message} (RPC failed) and ${directInsertError.message} (direct insert failed)`);
      }
      
      console.log('Service request created via direct insert:', directInsertData);
      return NextResponse.json({
        success: true,
        serviceRequest: directInsertData,
        message: 'Service request created successfully after payment (via direct insert)'
      });
    }

    // Get the created service request details
    const { data: serviceRequest, error } = await supabase
      .from('service_requests')
      .select('*')
      .eq('id', requestId)
      .single();

    if (error) {
      console.error('Service request creation error:', error);
      throw new Error(`Error creating service request: ${error.message}`);
    }

    if (serviceRequest) {
      console.log('Service request created successfully after payment:', serviceRequest);
      
      return NextResponse.json({
        success: true,
        serviceRequest,
        message: 'Service request created successfully after payment'
      });
    } else {
      throw new Error('Failed to create service request');
    }

  } catch (error) {
    console.error('Service request creation error after payment:', error);
    
    return NextResponse.json(
      {
        error: 'Failed to create service request after payment',
        message: error instanceof Error ? error.message : 'Unknown error occurred'
      },
      { status: 500 }
    );
  }
} 