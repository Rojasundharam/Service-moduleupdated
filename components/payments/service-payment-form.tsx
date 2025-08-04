'use client';

import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Loader2, IndianRupee, Lock, Shield } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Service } from '@/lib/services';

export interface PaymentFormData {
  amount: number;
  customerName: string;
  customerEmail: string;
  customerPhone: string;
  description: string;
  serviceId: string;
  notes?: string;
}

export interface ServicePaymentFormProps {
  service: Service;
  user: any;
  onPaymentSubmit: (data: PaymentFormData) => void;
  isSubmitting?: boolean;
}

export function ServicePaymentForm({ 
  service, 
  user, 
  onPaymentSubmit, 
  isSubmitting = false 
}: ServicePaymentFormProps) {
  // SECURITY FIX: Use server-validated amount, don't allow client modification
  const [formData, setFormData] = useState<PaymentFormData>({
    amount: service.amount || 100, // Read-only from service config
    customerName: user?.user_metadata?.full_name || user?.email?.split('@')[0] || '',
    customerEmail: user?.email || '',
    customerPhone: user?.user_metadata?.phone || '',
    description: `Payment for ${service.name}`,
    serviceId: service.id, // Include service ID for validation
    notes: ''
  });

  const [errors, setErrors] = useState<Record<string, string>>({});

  const validateForm = (): boolean => {
    const newErrors: Record<string, string> = {};

    if (!formData.customerName.trim()) {
      newErrors.customerName = 'Full name is required';
    }

    if (!formData.customerEmail.trim()) {
      newErrors.customerEmail = 'Email is required';
    } else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(formData.customerEmail)) {
      newErrors.customerEmail = 'Please enter a valid email address';
    }

    if (!formData.customerPhone.trim()) {
      newErrors.customerPhone = 'Phone number is required';
    } else if (!/^(\+91[-\s]?)?[6-9]\d{9}$/.test(formData.customerPhone.replace(/[\s-]/g, ''))) {
      newErrors.customerPhone = 'Please enter a valid Indian phone number';
    }

    // SECURITY: Validate amount matches service amount (client-side check)
    if (Math.abs(formData.amount - (service.amount || 0)) > 0.01) {
      newErrors.amount = 'Amount tampering detected. Please refresh the page.';
    }

    setErrors(newErrors);
    return Object.keys(newErrors).length === 0;
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    
    if (validateForm()) {
      onPaymentSubmit(formData);
    }
  };

  const handleInputChange = (field: keyof PaymentFormData, value: string | number) => {
    // SECURITY: Prevent amount modification
    if (field === 'amount') {
      console.warn('Attempted to modify amount field - ignoring');
      return;
    }

    setFormData(prev => ({ ...prev, [field]: value }));
    
    // Clear error when user starts typing
    if (errors[field]) {
      setErrors(prev => ({ ...prev, [field]: '' }));
    }
  };

  return (
    <Card className="w-full max-w-md mx-auto">
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <Lock className="h-5 w-5" />
          Secure Payment
        </CardTitle>
        <CardDescription>
          Complete your payment for {service.name}
        </CardDescription>
      </CardHeader>

      <CardContent>
        <form onSubmit={handleSubmit} className="space-y-4">
          {/* Service Information */}
          <div className="p-3 bg-gray-50 rounded-lg">
            <div className="flex items-center justify-between mb-2">
              <span className="text-sm font-medium">Service:</span>
              <Badge variant="secondary">{service.name}</Badge>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-sm font-medium">Amount:</span>
              <div className="flex items-center gap-1">
                <IndianRupee className="h-4 w-4" />
                <span className="font-semibold">{formData.amount.toFixed(2)}</span>
              </div>
            </div>
          </div>

          {/* Security Notice */}
          <Alert>
            <Shield className="h-4 w-4" />
            <AlertDescription>
              This is a secure payment gateway. Your payment information is encrypted and protected.
            </AlertDescription>
          </Alert>

          {/* Customer Name */}
              <div className="space-y-2">
                <Label htmlFor="customerName">Full Name *</Label>
                <Input
                  id="customerName"
              type="text"
                  value={formData.customerName}
                  onChange={(e) => handleInputChange('customerName', e.target.value)}
              placeholder="Enter your full name"
                  className={errors.customerName ? 'border-red-500' : ''}
                />
                {errors.customerName && (
              <p className="text-sm text-red-500">{errors.customerName}</p>
                )}
              </div>

          {/* Customer Email */}
              <div className="space-y-2">
            <Label htmlFor="customerEmail">Email Address *</Label>
                <Input
                  id="customerEmail"
                  type="email"
                  value={formData.customerEmail}
                  onChange={(e) => handleInputChange('customerEmail', e.target.value)}
              placeholder="Enter your email address"
                  className={errors.customerEmail ? 'border-red-500' : ''}
                />
                {errors.customerEmail && (
              <p className="text-sm text-red-500">{errors.customerEmail}</p>
                )}
            </div>

          {/* Customer Phone */}
            <div className="space-y-2">
            <Label htmlFor="customerPhone">Phone Number *</Label>
              <Input
                id="customerPhone"
                type="tel"
                value={formData.customerPhone}
                onChange={(e) => handleInputChange('customerPhone', e.target.value)}
              placeholder="Enter your phone number"
                className={errors.customerPhone ? 'border-red-500' : ''}
              />
              {errors.customerPhone && (
              <p className="text-sm text-red-500">{errors.customerPhone}</p>
              )}
          </div>

          {/* Notes */}
          <div className="space-y-2">
            <Label htmlFor="notes">Additional Notes (Optional)</Label>
            <Textarea
              id="notes"
              value={formData.notes}
              onChange={(e) => handleInputChange('notes', e.target.value)}
              placeholder="Any additional information..."
              rows={3}
            />
          </div>

          {/* Submit Button */}
          <Button
            type="submit"
            className="w-full" 
            disabled={isSubmitting}
          >
            {isSubmitting ? (
              <>
                <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                Processing...
              </>
            ) : (
              <>
                <IndianRupee className="mr-2 h-4 w-4" />
                Pay ₹{formData.amount.toFixed(2)}
              </>
            )}
          </Button>

          {/* Security Information */}
          <div className="text-xs text-gray-500 text-center">
            <p>🔒 Your payment is secured by HDFC Bank</p>
            <p>💳 Multiple payment options available</p>
          </div>
        </form>
      </CardContent>
    </Card>
  );
} 