import { NextRequest, NextResponse } from 'next/server';
import { hdfcPaymentService } from '@/lib/hdfc-payment';
import { HDFCRefundRequest } from '@/lib/types/payment';
<<<<<<< HEAD
import { createClient } from '@supabase/supabase-js';
=======
>>>>>>> 30fcdd3a1db3c6f39a8e5fcf6919cd8f42087813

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

<<<<<<< HEAD
    // SECURITY FIX: Validate refund amount against original transaction
    const supabase = createClient(
      process.env.NEXT_PUBLIC_SUPABASE_URL!,
      process.env.SUPABASE_SERVICE_ROLE_KEY!
    );

    // Get original transaction details
    const { data: originalTransaction, error: transactionError } = await supabase
      .from('transaction_details')
      .select('*')
      .eq('order_id', order_id)
      .single();

    if (transactionError || !originalTransaction) {
      console.error('SECURITY ALERT: Refund attempted for non-existent transaction', {
        orderId: order_id,
        requestedRefund: refund_amount,
        clientIP: request.headers.get('x-forwarded-for') || 'unknown',
        userAgent: request.headers.get('user-agent') || 'unknown'
      });

      return NextResponse.json(
        { error: 'Transaction not found. Cannot process refund.' },
        { status: 400 }
      );
    }

    // SECURITY: Validate refund amount doesn't exceed original payment
    const originalAmount = originalTransaction.amount || 0;
    if (refund_amount > originalAmount) {
      console.error('SECURITY ALERT: Refund amount exceeds original payment', {
        orderId: order_id,
        originalAmount,
        requestedRefund: refund_amount,
        clientIP: request.headers.get('x-forwarded-for') || 'unknown',
        userAgent: request.headers.get('user-agent') || 'unknown',
        timestamp: new Date().toISOString()
      });

      return NextResponse.json(
        { 
          error: 'Refund amount cannot exceed original payment amount.',
          originalAmount,
          requestedAmount: refund_amount
        },
        { status: 400 }
      );
    }

    // SECURITY: Check if transaction was successful (can only refund successful payments)
    if (originalTransaction.status !== 'CHARGED' && originalTransaction.status !== 'completed') {
      return NextResponse.json(
        { error: 'Can only refund successful payments.' },
        { status: 400 }
      );
    }

    // SECURITY: Check for existing refunds to prevent duplicate refunds
    const { data: existingRefunds, error: refundError } = await supabase
      .from('refund_requests')
      .select('*')
      .eq('order_id', order_id);

    if (existingRefunds && existingRefunds.length > 0) {
      const totalRefunded = existingRefunds.reduce((sum, refund) => sum + (refund.refund_amount || 0), 0);
      if (totalRefunded + refund_amount > originalAmount) {
        return NextResponse.json(
          { 
            error: 'Total refund amount would exceed original payment.',
            originalAmount,
            alreadyRefunded: totalRefunded,
            requestedRefund: refund_amount,
            maxAllowedRefund: originalAmount - totalRefunded
          },
          { status: 400 }
        );
      }
    }

=======
>>>>>>> 30fcdd3a1db3c6f39a8e5fcf6919cd8f42087813
    // Prepare refund data with required HDFC fields
    const refundData: HDFCRefundRequest = {
      order_id,
      refund_amount: hdfcPaymentService.formatAmount(refund_amount),
      refund_note: refund_note || `Refund for order ${order_id}`,
    };

<<<<<<< HEAD
    console.log('Processing HDFC refund with validated data:', {
      order_id,
      refund_amount: refundData.refund_amount,
      original_amount: originalAmount,
      validated: true
=======
    console.log('Processing HDFC refund:', {
      order_id,
      refund_amount: refundData.refund_amount
>>>>>>> 30fcdd3a1db3c6f39a8e5fcf6919cd8f42087813
    });

    // Process refund with HDFC
    const refundResponse = await hdfcPaymentService.processRefund(refundData);

<<<<<<< HEAD
    // Store refund record in database for audit trail
    try {
      await supabase
        .from('refund_requests')
        .insert([
          {
            order_id,
            original_transaction_id: originalTransaction.id,
            refund_amount: refund_amount,
            refund_note: refund_note || `Refund for order ${order_id}`,
            hdfc_refund_id: refundResponse.refund_id,
            hdfc_refund_ref_no: refundResponse.refund_ref_no,
            status: refundResponse.status,
            created_at: new Date().toISOString(),
            client_ip: request.headers.get('x-forwarded-for') || 'unknown',
            user_agent: request.headers.get('user-agent') || 'unknown'
          }
        ]);
    } catch (dbError) {
      console.warn('Failed to store refund record:', dbError);
      // Continue with successful refund response even if logging fails
    }

=======
>>>>>>> 30fcdd3a1db3c6f39a8e5fcf6919cd8f42087813
    console.log('HDFC refund processed successfully:', {
      refund_id: refundResponse.refund_id,
      order_id: refundResponse.order_id,
      refund_ref_no: refundResponse.refund_ref_no,
      status: refundResponse.status
    });

<<<<<<< HEAD
    return NextResponse.json({
      success: true,
      refund: refundResponse,
      message: 'Refund processed successfully',
      validation: {
        originalAmount,
        refundAmount: refund_amount,
        validated: true
      }
=======
    // Here you would typically save the refund response to your database
    // Example: await saveRefundResponse(refundResponse);

    return NextResponse.json({
      success: true,
      refund: refundResponse,
      message: 'Refund processed successfully'
>>>>>>> 30fcdd3a1db3c6f39a8e5fcf6919cd8f42087813
    });

  } catch (error) {
    console.error('HDFC refund processing error:', error);
    
    return NextResponse.json(
      {
        error: 'Failed to process refund',
        message: error instanceof Error ? error.message : 'Unknown error occurred'
      },
      { status: 500 }
    );
  }
} 