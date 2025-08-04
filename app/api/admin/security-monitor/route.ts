import { NextRequest, NextResponse } from 'next/server';
import { createClient } from '@supabase/supabase-js';

export async function GET(request: NextRequest) {
  try {
    const supabase = createClient(
      process.env.NEXT_PUBLIC_SUPABASE_URL!,
      process.env.SUPABASE_SERVICE_ROLE_KEY!
    );

    const { searchParams } = new URL(request.url);
    const severity = searchParams.get('severity');
    const eventType = searchParams.get('event_type');
    const limit = parseInt(searchParams.get('limit') || '100');

    // Build query
    let query = supabase
      .from('security_audit_log')
      .select('*')
      .order('detected_at', { ascending: false })
      .limit(limit);

    if (severity) {
      query = query.eq('severity', severity);
    }

    if (eventType) {
      query = query.eq('event_type', eventType);
    }

    const { data, error } = await query;

    if (error) {
      console.error('Error fetching security logs:', error);
      return NextResponse.json(
        { error: 'Failed to fetch security logs' },
        { status: 500 }
      );
    }

    // Analyze security events
    const analysis = {
      total_events: data?.length || 0,
      critical_events: data?.filter(e => e.severity === 'critical').length || 0,
      high_events: data?.filter(e => e.severity === 'high').length || 0,
      parameter_manipulation_attempts: data?.filter(e => 
        e.event_type === 'amount_manipulation' || 
        e.event_type === 'invalid_signature' ||
        e.event_type === 'unknown_order_response'
      ).length || 0,
      unique_ips: [...new Set(data?.map(e => e.ip_address).filter(Boolean))].length,
      events_by_type: data?.reduce((acc: any, event: any) => {
        acc[event.event_type] = (acc[event.event_type] || 0) + 1;
        return acc;
      }, {}),
      recent_critical_events: data?.filter(e => e.severity === 'critical').slice(0, 10)
    };

    return NextResponse.json({
      analysis,
      events: data
    });

  } catch (error) {
    console.error('Security monitor error:', error);
    return NextResponse.json(
      { error: 'Failed to monitor security' },
      { status: 500 }
    );
  }
}

// POST endpoint to manually log security events
export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const { eventType, severity, description, orderId, eventData } = body;

    if (!eventType || !severity || !description) {
      return NextResponse.json(
        { error: 'Missing required fields: eventType, severity, description' },
        { status: 400 }
      );
    }

    const supabase = createClient(
      process.env.NEXT_PUBLIC_SUPABASE_URL!,
      process.env.SUPABASE_SERVICE_ROLE_KEY!
    );

    const { data, error } = await supabase
      .from('security_audit_log')
      .insert([{
        event_type: eventType,
        severity,
        event_description: description,
        order_id: orderId,
        event_data: eventData,
        ip_address: request.headers.get('x-forwarded-for') || 'unknown',
        detected_at: new Date().toISOString()
      }])
      .select()
      .single();

    if (error) {
      console.error('Error logging security event:', error);
      return NextResponse.json(
        { error: 'Failed to log security event' },
        { status: 500 }
      );
    }

    return NextResponse.json({
      success: true,
      event: data
    });

  } catch (error) {
    console.error('Security logging error:', error);
    return NextResponse.json(
      { error: 'Failed to log security event' },
      { status: 500 }
    );
  }
}