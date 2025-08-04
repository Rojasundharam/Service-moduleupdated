import { NextRequest, NextResponse } from 'next/server';
import { transactionTrackingService } from '@/lib/transaction-tracking';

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

    console.log('Checking payment status for order:', orderId);

    // Get transaction details from database (returns an array)
    const transactions = await transactionTrackingService.getTransactionDetails(orderId);

    if (!transactions || transactions.length === 0) {
      return NextResponse.json(
        { 
          success: false, 
          error: 'Transaction not found',
          order_id: orderId 
        },
        { status: 404 }
      );
    }

    // Get the most recent transaction
    const transaction = transactions[0];

    console.log('Transaction found:', {
      order_id: transaction.order_id,
      status: transaction.status,
      amount: transaction.transaction_amount
    });

    return NextResponse.json({
      success: true,
      transaction: {
        order_id: transaction.order_id,
        transaction_id: transaction.transaction_id || transaction.hdfc_transaction_id,
        hdfc_transaction_id: transaction.hdfc_transaction_id,
        status: transaction.status,
        amount: transaction.transaction_amount,
        currency: transaction.currency,
        customer_email: transaction.customer_email,
        created_at: transaction.created_at
      }
    });

  } catch (error) {
    console.error('Error checking payment status:', error);
    
    return NextResponse.json(
      { 
        error: 'Failed to check payment status',
        message: error instanceof Error ? error.message : 'Unknown error'
      },
      { status: 500 }
    );
  }
} 