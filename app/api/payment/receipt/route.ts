import { NextRequest, NextResponse } from 'next/server';
import { createClient } from '@supabase/supabase-js';

export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url);
    const orderId = searchParams.get('order_id');

    if (!orderId) {
      return NextResponse.json(
        { error: 'Order ID is required' },
        { status: 400 }
      );
    }

    // SECURITY: Validate order ID format to prevent injection
    if (!/^[A-Za-z0-9_-]+$/.test(orderId)) {
      return NextResponse.json(
        { error: 'Invalid order ID format' },
        { status: 400 }
      );
    }

    // Create Supabase client
    const supabase = createClient(
      process.env.NEXT_PUBLIC_SUPABASE_URL!,
      process.env.SUPABASE_SERVICE_ROLE_KEY!
    );

    // Get transaction details
    const { data: transactionDetails, error: transactionError } = await supabase
      .from('transaction_details')
      .select('*')
      .eq('order_id', orderId)
      .single();

    // Also try to get service request data
    const { data: serviceRequest, error: serviceError } = await supabase
      .from('service_requests')
      .select(`
        id,
        services (
          id,
          name,
          amount
        )
      `)
      .eq('id', orderId.replace('ORD', '')) // Try to match service request
      .single();

    let paymentData = {
      orderId,
      transactionId: transactionDetails?.transaction_id || 'N/A',
      amount: '0.00', // Default to 0, will be overridden by database data
      currency: 'INR',
      paymentMethod: 'HDFC SmartGateway',
      serviceName: 'Service Request',
      status: 'Completed',
      transactionDate: new Date().toISOString(),
      bankReference: transactionDetails?.bank_ref_no || 'N/A',
      customerEmail: transactionDetails?.customer_email || 'N/A',
      customerPhone: transactionDetails?.customer_phone || 'N/A'
    };

    // SECURITY: Use validated data from transaction_details table
    if (transactionDetails) {
      paymentData = {
        ...paymentData,
        amount: (transactionDetails.transaction_amount || 0).toFixed(2),
        status: transactionDetails.status || 'Completed',
        transactionDate: transactionDetails.transaction_date || new Date().toISOString(),
        bankReference: transactionDetails.bank_ref_no || 'N/A',
        customerEmail: transactionDetails.customer_email || 'N/A',
        customerPhone: transactionDetails.customer_phone || 'N/A'
      };
    }

    // If we found service request data, use it
    if (serviceRequest && serviceRequest.services) {
      paymentData = {
        ...paymentData,
        amount: (serviceRequest.services as any).amount?.toFixed(2) || '100.00',
        serviceName: (serviceRequest.services as any).name || 'Service Request'
      };
    }

    // Generate receipt HTML
    const receiptHtml = `
      <!DOCTYPE html>
      <html lang="en">
      <head>
        <meta charset="UTF-8">
        <meta name="viewport" content="width=device-width, initial-scale=1.0">
        <title>Payment Receipt - ${orderId}</title>
        <style>
          body { font-family: Arial, sans-serif; margin: 0; padding: 20px; background: #f5f5f5; }
          .receipt { max-width: 600px; margin: 0 auto; background: white; padding: 30px; border-radius: 10px; box-shadow: 0 2px 10px rgba(0,0,0,0.1); }
          .header { text-align: center; border-bottom: 2px solid #333; padding-bottom: 20px; margin-bottom: 30px; }
          .logo { font-size: 24px; font-weight: bold; color: #333; }
          .receipt-title { font-size: 18px; color: #666; margin-top: 10px; }
          .details { margin-bottom: 30px; }
          .row { display: flex; justify-content: space-between; margin-bottom: 10px; padding: 8px 0; border-bottom: 1px solid #eee; }
          .label { font-weight: bold; color: #333; }
          .value { color: #666; }
          .amount { font-size: 20px; font-weight: bold; color: #2c5aa0; }
          .status { padding: 5px 15px; border-radius: 20px; font-size: 12px; font-weight: bold; }
          .status.completed { background: #d4edda; color: #155724; }
          .footer { text-align: center; margin-top: 30px; padding-top: 20px; border-top: 1px solid #eee; color: #666; font-size: 12px; }
          @media print { body { background: white; } .receipt { box-shadow: none; } }
        </style>
      </head>
      <body>
        <div class="receipt">
          <div class="header">
            <div class="logo">JKKN Institutions</div>
            <div class="receipt-title">Payment Receipt</div>
          </div>
          
          <div class="details">
            <div class="row">
              <span class="label">Order ID:</span>
              <span class="value">${paymentData.orderId}</span>
            </div>
            <div class="row">
              <span class="label">Transaction ID:</span>
              <span class="value">${paymentData.transactionId}</span>
            </div>
            <div class="row">
              <span class="label">Service:</span>
              <span class="value">${paymentData.serviceName}</span>
            </div>
            <div class="row">
              <span class="label">Amount:</span>
              <span class="value amount">₹${paymentData.amount}</span>
            </div>
            <div class="row">
              <span class="label">Currency:</span>
              <span class="value">${paymentData.currency}</span>
            </div>
            <div class="row">
              <span class="label">Payment Method:</span>
              <span class="value">${paymentData.paymentMethod}</span>
            </div>
            <div class="row">
              <span class="label">Status:</span>
              <span class="value">
                <span class="status completed">${paymentData.status}</span>
              </span>
            </div>
            <div class="row">
              <span class="label">Bank Reference:</span>
              <span class="value">${paymentData.bankReference}</span>
            </div>
            <div class="row">
              <span class="label">Transaction Date:</span>
              <span class="value">${new Date(paymentData.transactionDate).toLocaleString('en-IN')}</span>
            </div>
            <div class="row">
              <span class="label">Customer Email:</span>
              <span class="value">${paymentData.customerEmail}</span>
            </div>
            <div class="row">
              <span class="label">Customer Phone:</span>
              <span class="value">${paymentData.customerPhone}</span>
            </div>
          </div>
          
          <div class="footer">
            <p>Thank you for your payment!</p>
            <p>This is a computer-generated receipt. No signature required.</p>
            <p>For any queries, please contact our support team.</p>
          </div>
        </div>
      </body>
      </html>
    `;

    return new NextResponse(receiptHtml, {
      headers: {
        'Content-Type': 'text/html',
        'Cache-Control': 'no-cache, no-store, must-revalidate'
      }
    });

  } catch (error) {
    console.error('Receipt generation error:', error);
    
    return NextResponse.json(
      { error: 'Failed to generate receipt' },
      { status: 500 }
    );
  }
} 