import { NextRequest, NextResponse } from 'next/server';
import { hdfcPaymentService } from '@/lib/hdfc-payment';
import { HDFCRefundRequest } from '@/lib/types/payment';
import { createClient } from '@supabase/supabase-js';

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const { order_id, refund_amount, refund_note } = body;

    // Validate required fields
    if (!order_id || !refund_amount) {
      return NextResponse.json(
        { error: 'Missing required fields: order_id, refund_amount' },
        { status: 400 }
      );
    }

    // Validate refund amount
    if (isNaN(refund_amount) || refund_amount <= 0) {
      return NextResponse.json(
        { error: 'Invalid refund amount. Must be a positive number.' },
        { status: 400 }
      );
    }

    // SECURITY FIX: Validate refund amount against original transaction
    const supabase = createClient(
      process.env.NEXT_PUBLIC_SUPABASE_URL!,
      process.env.SUPABASE_SERVICE_ROLE_KEY!
    );

    // Get original transaction details
    const { data: transaction, error: transactionError } = await supabase
      .from('transaction_details')
      .select('transaction_amount, status')
      .eq('order_id', order_id)
      .single();

    if (transactionError || !transaction) {
      return NextResponse.json(
        { error: 'Original transaction not found' },
        { status: 404 }
      );
    }

    // Validate transaction status
    if (transaction.status !== 'CHARGED') {
      return NextResponse.json(
        { error: 'Transaction is not in CHARGED status. Cannot process refund.' },
        { status: 400 }
      );
    }

    // Validate refund amount doesn't exceed original amount
    const originalAmount = transaction.transaction_amount || 0;
    if (refund_amount > originalAmount) {
      return NextResponse.json(
        { 
          error: 'Refund amount cannot exceed original transaction amount',
          originalAmount,
          requestedRefund: refund_amount
        },
        { status: 400 }
      );
    }

    // Prepare refund data with required HDFC fields
    const refundData: HDFCRefundRequest = {
      order_id,
      refund_amount: refund_amount.toString(),
      refund_note: refund_note || `Refund for order ${order_id}`,
    };

    console.log('Processing HDFC refund with validated data:', {
      order_id,
      refund_amount: refundData.refund_amount,
      original_amount: originalAmount,
      validated: true
    });

    // Process refund through HDFC
    const refundResult = await hdfcPaymentService.processRefund(refundData);

    // Log refund result
    console.log('Refund processed:', refundResult);

    return NextResponse.json({
      success: true,
      refund: refundResult,
      order_id,
      refund_amount
    });

  } catch (error) {
    console.error('Refund processing error:', error);
    
    return NextResponse.json(
      {
        error: 'Failed to process refund',
        message: error instanceof Error ? error.message : 'Unknown error occurred'
      },
      { status: 500 }
    );
  }
} 