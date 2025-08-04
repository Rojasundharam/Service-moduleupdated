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
  service: any;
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

    if (formData.amount <= 0) {
      newErrors.amount = 'Invalid service amount. Please contact support.';
    }

    setErrors(newErrors);
    return Object.keys(newErrors).length === 0;
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    
    if (validateForm()) {
      // SECURITY: Always use service amount, never client amount
      const securePaymentData = {
        ...formData,
        amount: service.amount || 100, // Force service amount
        serviceId: service.id // Ensure service ID is included
      };
      onPaymentSubmit(securePaymentData);
    }
  };

  const handleInputChange = (field: keyof PaymentFormData, value: string | number) => {
    // SECURITY: Don't allow amount modification
    if (field === 'amount') {
      console.warn('Attempt to modify payment amount blocked for security');
      return;
    }

    setFormData(prev => ({ ...prev, [field]: value }));
    // Clear error when user starts typing
    if (errors[field]) {
      setErrors(prev => ({ ...prev, [field]: '' }));
    }
  };

  const formatAmount = (amount: number) => 
    new Intl.NumberFormat('en-IN', {
      style: 'currency',
      currency: service.currency || 'INR'
    }).format(amount);

  return (
    <Card className="w-full max-w-2xl mx-auto">
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <IndianRupee className="h-5 w-5" />
          Complete Payment for {service.name}
        </CardTitle>
        <CardDescription>
          Please review your payment details below
        </CardDescription>
      </CardHeader>
      <CardContent>
        <form onSubmit={handleSubmit} className="space-y-6">
          {/* Service Details - Read Only */}
          <div className="bg-gray-50 p-4 rounded-lg">
            <h3 className="font-semibold text-lg mb-3">Service Details</h3>
            <div className="grid grid-cols-2 gap-4 text-sm">
              <div>
                <Label className="text-gray-600">Service Name</Label>
                <p className="font-medium">{service.name}</p>
              </div>
              <div>
                <Label className="text-gray-600">Payment Method</Label>
                <Badge variant="outline" className="ml-2">
                  {service.payment_method}
                </Badge>
              </div>
              <div>
                <Label className="text-gray-600">Service Amount</Label>
                <div className="flex items-center gap-2">
                  <p className="font-bold text-xl text-green-600">
                    {formatAmount(service.amount || 0)}
                  </p>
                  <Lock className="h-4 w-4 text-gray-500" title="Amount is secured and cannot be modified" />
                </div>
              </div>
              <div>
                <Label className="text-gray-600">Currency</Label>
                <p className="font-medium">{service.currency || 'INR'}</p>
              </div>
            </div>
            
            {/* Security Indicator */}
            <div className="mt-3 flex items-center gap-2 text-sm text-gray-600">
              <Shield className="h-4 w-4 text-green-600" />
              <span>Amount is validated server-side to prevent tampering</span>
            </div>
          </div>

          {/* Customer Information */}
          <div className="space-y-4">
            <h3 className="font-semibold text-lg">Customer Information</h3>
            
            <div>
              <Label htmlFor="customerName">Full Name *</Label>
              <Input
                id="customerName"
                type="text"
                placeholder="Enter your full name"
                value={formData.customerName}
                onChange={(e) => handleInputChange('customerName', e.target.value)}
                disabled={isSubmitting}
                className={errors.customerName ? 'border-red-500' : ''}
              />
              {errors.customerName && (
                <p className="text-red-500 text-sm mt-1">{errors.customerName}</p>
              )}
            </div>

            <div>
              <Label htmlFor="customerEmail">Email Address *</Label>
              <Input
                id="customerEmail"
                type="email"
                placeholder="Enter your email address"
                value={formData.customerEmail}
                onChange={(e) => handleInputChange('customerEmail', e.target.value)}
                disabled={isSubmitting}
                className={errors.customerEmail ? 'border-red-500' : ''}
              />
              {errors.customerEmail && (
                <p className="text-red-500 text-sm mt-1">{errors.customerEmail}</p>
              )}
            </div>

            <div>
              <Label htmlFor="customerPhone">Phone Number *</Label>
              <Input
                id="customerPhone"
                type="tel"
                placeholder="+91 98765 43210"
                value={formData.customerPhone}
                onChange={(e) => handleInputChange('customerPhone', e.target.value)}
                disabled={isSubmitting}
                className={errors.customerPhone ? 'border-red-500' : ''}
              />
              {errors.customerPhone && (
                <p className="text-red-500 text-sm mt-1">{errors.customerPhone}</p>
              )}
            </div>

            <div>
              <Label htmlFor="notes">Additional Notes (Optional)</Label>
              <Textarea
                id="notes"
                placeholder="Any additional information or special requests"
                value={formData.notes}
                onChange={(e) => handleInputChange('notes', e.target.value)}
                disabled={isSubmitting}
                rows={3}
              />
            </div>
          </div>

          {/* Security Notice */}
          <Alert>
            <Shield className="h-4 w-4" />
            <AlertDescription>
              <strong>Security Notice:</strong> Payment amounts are validated server-side against our secure database to prevent manipulation. 
              Your payment data is encrypted and processed through bank-grade security systems.
            </AlertDescription>
          </Alert>

          {/* Error Display */}
          {Object.keys(errors).length > 0 && (
            <Alert variant="destructive">
              <AlertDescription>
                Please fix the errors above before proceeding with payment.
              </AlertDescription>
            </Alert>
          )}

          {/* Submit Button */}
          <Button 
            type="submit" 
            className="w-full" 
            size="lg"
            disabled={isSubmitting || Object.keys(errors).length > 0}
          >
            {isSubmitting ? (
              <>
                <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                Processing Payment...
              </>
            ) : (
              <>
                <IndianRupee className="mr-2 h-4 w-4" />
                Pay {formatAmount(service.amount || 0)}
              </>
            )}
          </Button>

          {/* Security Features */}
          <div className="text-center space-y-2">
            <div className="flex justify-center items-center space-x-4 text-xs text-gray-500">
              <div className="flex items-center gap-1">
                <Shield className="h-3 w-3" />
                SSL Secured
              </div>
              <div className="flex items-center gap-1">
                <Lock className="h-3 w-3" />
                256-bit Encryption
              </div>
              <div>PCI DSS Compliant</div>
            </div>
            <p className="text-xs text-gray-500">
              Your payment information is secure and protected
            </p>
          </div>
        </form>
      </CardContent>
    </Card>
  );
} 