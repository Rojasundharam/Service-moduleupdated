import { useState } from 'react';
import { useAuth } from '@/hooks/use-auth';
import { toast } from 'sonner';

interface PaymentSession {
  session_id: string;
  redirect_url: string;
  order_id: string;
  amount: number;
  customer: {
    name: string;
    email: string;
    phone: string;
  };
}

export function useSecurePayment() {
  const [loading, setLoading] = useState(false);
  const { user, token } = useAuth();

  const createSecurePayment = async (
    serviceId: string,
    serviceRequestId?: string
  ): Promise<PaymentSession | null> => {
    if (!user) {
      toast.error('Please login to make payments');
      return null;
    }

    setLoading(true);

    try {
      const response = await fetch('/api/payment/session-secure', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': token ? `Bearer ${token}` : ''
        },
        body: JSON.stringify({
          serviceId,
          serviceRequestId
        })
      });

      const data = await response.json();

      if (!response.ok) {
        // Handle specific error cases
        if (response.status === 401) {
          toast.error('Session expired. Please login again.');
          // Trigger logout/redirect to login
          window.location.href = '/login';
          return null;
        }

        if (data.error === 'Email verification required before making payments') {
          toast.error('Please verify your email before making payments');
          // Could redirect to email verification page
          return null;
        }

        if (data.error === 'Please update your phone number in profile settings before making payment') {
          toast.error('Please update your phone number in profile settings');
          // Could redirect to profile settings
          return null;
        }

        toast.error(data.error || 'Failed to create payment session');
        return null;
      }

      // Log successful payment initiation
      console.log('Secure payment initiated:', {
        orderId: data.order_id,
        amount: data.amount,
        customer: data.customer
      });

      // Show success message with customer details
      toast.success(
        `Payment session created for ${data.customer.name} (${data.customer.email})`
      );

      return data.session;

    } catch (error) {
      console.error('Payment error:', error);
      toast.error('Network error. Please try again.');
      return null;
    } finally {
      setLoading(false);
    }
  };

  const redirectToPayment = (session: PaymentSession) => {
    if (session.redirect_url) {
      window.location.href = session.redirect_url;
    } else {
      toast.error('Invalid payment session');
    }
  };

  const initiateSecurePayment = async (
    serviceId: string,
    serviceRequestId?: string
  ) => {
    const session = await createSecurePayment(serviceId, serviceRequestId);
    
    if (session) {
      // Small delay to show the success message
      setTimeout(() => {
        redirectToPayment(session);
      }, 1000);
    }
  };

  return {
    loading,
    createSecurePayment,
    redirectToPayment,
    initiateSecurePayment,
    isAuthenticated: !!user
  };
}

// Example usage in a component:
/*
function PaymentButton({ serviceId, serviceRequestId }) {
  const { loading, initiateSecurePayment, isAuthenticated } = useSecurePayment();

  if (!isAuthenticated) {
    return (
      <button onClick={() => window.location.href = '/login'}>
        Login to Pay
      </button>
    );
  }

  return (
    <button 
      onClick={() => initiateSecurePayment(serviceId, serviceRequestId)}
      disabled={loading}
    >
      {loading ? 'Processing...' : 'Pay Now'}
    </button>
  );
}
*/