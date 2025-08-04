import { transactionTrackingService } from './transaction-tracking';

export interface ValidationResult {
  isValid: boolean;
  errors: string[];
  securityFlags: {
    amountManipulation?: boolean;
    unknownOrder?: boolean;
    invalidSignature?: boolean;
    replayAttack?: boolean;
    suspiciousPattern?: boolean;
  };
}

export class SecurityValidationService {
  /**
   * Validate payment amount against original transaction
   */
  async validatePaymentAmount(
    orderId: string, 
    receivedAmount: number | string,
    tolerance: number = 0.01
  ): Promise<ValidationResult> {
    const errors: string[] = [];
    const securityFlags: any = {};

    try {
      // Get original transaction
      const originalTransaction = await transactionTrackingService.getTransactionByOrderId(orderId);
      
      if (!originalTransaction) {
        errors.push('Transaction not found for order ID');
        securityFlags.unknownOrder = true;
        return { isValid: false, errors, securityFlags };
      }

      // Parse amounts
      const originalAmount = parseFloat(originalTransaction.transaction_amount?.toString() || '0');
      const receivedAmountNum = typeof receivedAmount === 'string' ? parseFloat(receivedAmount) : receivedAmount;

      // Check for amount manipulation
      if (Math.abs(originalAmount - receivedAmountNum) > tolerance) {
        errors.push(`Amount mismatch: Expected ${originalAmount}, received ${receivedAmountNum}`);
        securityFlags.amountManipulation = true;
        
        // Log security event
        await transactionTrackingService.logSecurityEvent({
          eventType: 'amount_manipulation',
          severity: 'critical',
          description: `Payment amount manipulation detected. Expected: ${originalAmount}, Received: ${receivedAmountNum}`,
          orderId,
          eventData: {
            originalAmount,
            receivedAmount: receivedAmountNum,
            difference: receivedAmountNum - originalAmount
          }
        });
      }

      return {
        isValid: errors.length === 0,
        errors,
        securityFlags
      };
    } catch (error) {
      errors.push(`Validation error: ${error instanceof Error ? error.message : 'Unknown error'}`);
      return { isValid: false, errors, securityFlags };
    }
  }

  /**
   * Validate transaction parameters
   */
  async validateTransactionParameters(params: {
    orderId: string;
    transactionId?: string;
    amount: string | number;
    status?: string;
    customerEmail?: string;
    customerName?: string;
    customerPhone?: string;
  }): Promise<ValidationResult> {
    const errors: string[] = [];
    const securityFlags: any = {};

    // Validate order ID format - prevent SQL injection
    if (!params.orderId || !/^[A-Za-z0-9_-]+$/.test(params.orderId)) {
      errors.push('Invalid order ID format');
      securityFlags.suspiciousPattern = true;
    }

    // Validate transaction ID if provided - alphanumeric only
    if (params.transactionId && !/^[A-Za-z0-9_-]+$/.test(params.transactionId)) {
      errors.push('Invalid transaction ID format');
      securityFlags.suspiciousPattern = true;
    }

    // Validate amount against database
    const amountValidation = await this.validatePaymentAmount(params.orderId, params.amount);
    if (!amountValidation.isValid) {
      errors.push(...amountValidation.errors);
      Object.assign(securityFlags, amountValidation.securityFlags);
    }

    // Validate email format if provided
    if (params.customerEmail) {
      const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
      if (!emailRegex.test(params.customerEmail)) {
        errors.push('Invalid email format');
      }
    }

    // Validate customer name - prevent XSS and SQL injection
    if (params.customerName) {
      // Allow only letters, spaces, dots, and hyphens
      if (!/^[a-zA-Z\s\.\-']+$/.test(params.customerName)) {
        errors.push('Invalid customer name format - only letters, spaces, dots, and hyphens allowed');
        securityFlags.suspiciousPattern = true;
      }
      
      // Check for common SQL injection patterns
      const sqlPatterns = ['DROP', 'DELETE', 'INSERT', 'UPDATE', 'SELECT', '--', '/*', '*/'];
      const upperName = params.customerName.toUpperCase();
      if (sqlPatterns.some(pattern => upperName.includes(pattern))) {
        errors.push('Suspicious pattern detected in customer name');
        securityFlags.suspiciousPattern = true;
      }
    }

    // Validate phone number - Indian format
    if (params.customerPhone) {
      // Indian phone number: +91 or 0 followed by 10 digits
      if (!/^(\+91|0)?[6-9]\d{9}$/.test(params.customerPhone.replace(/[\s-]/g, ''))) {
        errors.push('Invalid phone number - must be a valid Indian mobile number');
      }
    }

    // Validate customer details against original transaction if order exists
    if (params.orderId && (params.customerEmail || params.customerPhone)) {
      try {
        const originalTransaction = await transactionTrackingService.getTransactionByOrderId(params.orderId);
        if (originalTransaction) {
          // Check if email matches
          if (params.customerEmail && originalTransaction.customer_email && 
              params.customerEmail.toLowerCase() !== originalTransaction.customer_email.toLowerCase()) {
            errors.push('Customer email does not match original transaction');
            securityFlags.suspiciousPattern = true;
            
            await transactionTrackingService.logSecurityEvent({
              eventType: 'customer_data_mismatch',
              severity: 'high',
              description: 'Customer email mismatch detected',
              orderId: params.orderId,
              eventData: {
                originalEmail: originalTransaction.customer_email,
                receivedEmail: params.customerEmail
              }
            });
          }
        }
      } catch (error) {
        console.error('Error validating customer details:', error);
      }
    }

    return {
      isValid: errors.length === 0,
      errors,
      securityFlags
    };
  }

  /**
   * Check for replay attacks
   */
  async checkReplayAttack(
    orderId: string,
    transactionId: string
  ): Promise<boolean> {
    try {
      const transactions = await transactionTrackingService.getTransactionDetails(orderId);
      
      // Check if this transaction ID has been processed before
      const duplicateTransaction = transactions.find(
        t => t.transaction_id === transactionId && t.status === 'CHARGED'
      );

      if (duplicateTransaction) {
        await transactionTrackingService.logSecurityEvent({
          eventType: 'replay_attack',
          severity: 'critical',
          description: 'Potential replay attack detected - duplicate transaction ID',
          orderId,
          eventData: {
            transactionId,
            existingTransactionId: duplicateTransaction.id
          }
        });
        return true;
      }

      return false;
    } catch (error) {
      console.error('Error checking replay attack:', error);
      return false;
    }
  }

  /**
   * Validate request origin and headers
   */
  validateRequestOrigin(request: Request): ValidationResult {
    const errors: string[] = [];
    const securityFlags: any = {};

    // Check for required headers
    const userAgent = request.headers.get('user-agent');
    const origin = request.headers.get('origin');
    const referer = request.headers.get('referer');

    if (!userAgent) {
      errors.push('Missing user-agent header');
      securityFlags.suspiciousPattern = true;
    }

    // Check if request comes from expected origins
    const allowedOrigins = [
      process.env.NEXT_PUBLIC_APP_URL,
      process.env.NEXT_PUBLIC_BASE_URL,
      'https://secure.ccavenue.com',
      'https://api.ccavenue.com'
    ].filter(Boolean);

    if (origin && !allowedOrigins.some(allowed => origin.startsWith(allowed!))) {
      errors.push('Request from unauthorized origin');
      securityFlags.suspiciousPattern = true;
    }

    return {
      isValid: errors.length === 0,
      errors,
      securityFlags
    };
  }

  /**
   * Comprehensive security validation for payment responses
   */
  async validatePaymentResponse(
    request: Request,
    paymentData: {
      orderId: string;
      transactionId: string;
      amount: string;
      status: string;
      signature?: string;
      customerName?: string;
      customerEmail?: string;
      customerPhone?: string;
    }
  ): Promise<ValidationResult> {
    const allErrors: string[] = [];
    const allSecurityFlags: any = {};

    // 1. Validate request origin
    const originValidation = this.validateRequestOrigin(request);
    if (!originValidation.isValid) {
      allErrors.push(...originValidation.errors);
      Object.assign(allSecurityFlags, originValidation.securityFlags);
    }

    // 2. Validate transaction parameters including customer details
    const paramValidation = await this.validateTransactionParameters({
      orderId: paymentData.orderId,
      transactionId: paymentData.transactionId,
      amount: paymentData.amount,
      status: paymentData.status,
      customerName: paymentData.customerName,
      customerEmail: paymentData.customerEmail,
      customerPhone: paymentData.customerPhone
    });
    if (!paramValidation.isValid) {
      allErrors.push(...paramValidation.errors);
      Object.assign(allSecurityFlags, paramValidation.securityFlags);
    }

    // 3. Check for replay attacks
    if (paymentData.status === 'CHARGED') {
      const isReplay = await this.checkReplayAttack(
        paymentData.orderId,
        paymentData.transactionId
      );
      if (isReplay) {
        allErrors.push('Replay attack detected');
        allSecurityFlags.replayAttack = true;
      }
    }

    // Log comprehensive validation result if there are security issues
    if (allErrors.length > 0) {
      await transactionTrackingService.logSecurityEvent({
        eventType: 'payment_validation_failed',
        severity: 'high',
        description: 'Payment response validation failed',
        orderId: paymentData.orderId,
        eventData: {
          errors: allErrors,
          securityFlags: allSecurityFlags,
          paymentData
        }
      });
    }

    return {
      isValid: allErrors.length === 0,
      errors: allErrors,
      securityFlags: allSecurityFlags
    };
  }
}

export const securityValidationService = new SecurityValidationService();