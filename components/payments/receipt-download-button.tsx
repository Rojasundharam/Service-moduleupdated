'use client';

import { Button } from '@/components/ui/button';
import { Receipt } from 'lucide-react';

interface ReceiptDownloadButtonProps {
  orderId?: string | null;
  transactionId?: string | null;
}

export function ReceiptDownloadButton({ orderId, transactionId }: ReceiptDownloadButtonProps) {
  const handleDownload = () => {
    // Additional validation to ensure orderId is a valid string
    if (!orderId || 
        typeof orderId !== 'string' || 
        orderId.trim() === '' || 
        orderId === 'null' || 
        orderId === 'undefined') {
      alert('Order ID is required to generate receipt');
      return;
    }

    try {
      const params = new URLSearchParams();
      params.append('order_id', orderId.trim());
      
      if (transactionId && 
          typeof transactionId === 'string' && 
          transactionId.trim() !== '' && 
          transactionId !== 'null' && 
          transactionId !== 'undefined') {
        params.append('transaction_id', transactionId.trim());
      }

      // Open receipt in new tab
      const receiptUrl = `/api/payment/receipt?${params.toString()}`;
      console.log('Opening receipt URL:', receiptUrl);
      window.open(receiptUrl, '_blank');
    } catch (error) {
      console.error('Error generating receipt URL:', error);
      alert('Error generating receipt. Please try again.');
    }
  };

  return (
    <Button 
      className="w-full bg-blue-600 hover:bg-blue-700 text-white" 
      size="lg"
      onClick={handleDownload}
      disabled={!orderId}
    >
      <Receipt className="mr-2 h-5 w-5" />
      📄 Download Receipt
    </Button>
  );
} 