import crypto from 'crypto';

export type PaymentEnvironment = 'sandbox' | 'production' | 'mock';

export interface HDFCConfig {
  apiKey: string;
  merchantId: string;
  paymentPageClientId: string;
  responseKey: string;
  environment: PaymentEnvironment;
  baseUrl: string;
  returnUrl: string;
  successUrl: string;
  cancelUrl: string;
}

export interface HDFCPaymentSession {
  order_id: string;
  amount: string;
  customer_id: string;
  customer_email: string;
  customer_phone: string;
  payment_page_client_id: string;
  return_url: string;
  description: string;
  first_name: string;
  last_name: string;
}

export interface HDFCSessionResponse {
  session_id?: string;
  redirect_url?: string;
  payment_links?: {
    web?: string;
    mobile?: string;
  };
  status?: string;
  message?: string;
}

export interface HDFCOrderStatusResponse {
  order_id: string;
  status: string;
  amount: string;
  currency: string;
  transaction_id?: string;
  bank_ref_no?: string;
  response_code?: string;
  response_message?: string;
  customer_id?: string;
  merchant_id?: string;
  payment_method?: string;
  created_at?: string;
  updated_at?: string;
  customer_email?: string;
}

export interface HDFCRefundRequest {
  order_id: string;
  refund_amount: string;
  refund_reason?: string;
}

export interface HDFCRefundResponse {
  refund_ref_no: string;
  status: string;
  message: string;
}

export interface HDFCWebhookEvent {
  order_id: string;
  transaction_id: string;
  amount: string;
  currency: string;
  status: string;
  signature: string;
  [key: string]: any;
}

class HDFCPaymentService {
  private config: HDFCConfig;

  constructor() {
    this.config = this.getConfig();
    this.validateConfig();
  }

  async getPaymentStatus(orderId: string): Promise<HDFCOrderStatusResponse> {
    this.validateConfig();

    console.log('Getting payment status for order:', orderId);
    console.log('Using config:', {
      baseUrl: this.config.baseUrl,
      merchantId: this.config.merchantId,
      hasApiKey: !!this.config.apiKey
    });

    try {
      // Extract customer ID from order ID if possible
      const customerId = `CUST${orderId.substring(3, 11)}`;
      
      const url = `${this.config.baseUrl}/orders/${orderId}?customer_id=${customerId}`;
      
      console.log('Calling HDFC Order Status API:', url);
      
      const response = await fetch(url, {
        method: 'GET',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': this.getAuthHeader(),
          'version': '2023-06-30',
          'x-merchantid': this.config.merchantId,
          'x-customerid': customerId,
          'x-resellerid': 'hdfc_reseller'
        }
      });

      if (!response.ok) {
        const errorText = await response.text();
        throw new Error(`HDFC API Error: ${response.status} - ${errorText}`);
      }

      const data = await response.json();
      
      // Map HDFC response fields to our interface
      const mappedResponse: HDFCOrderStatusResponse = {
        order_id: data.order_id,
        status: data.order_status || data.status,
        amount: data.amount,
        currency: data.currency || 'INR',
        transaction_id: data.transaction_id || data.txn_id,
        bank_ref_no: data.bank_ref_no || data.gateway_response?.rrn,
        response_code: data.gateway_response?.resp_code || data.resp_code,
        response_message: data.gateway_response?.resp_message || data.resp_message,
        customer_id: data.customer_id,
        merchant_id: data.merchant_id,
        payment_method: data.payment_method,
        created_at: data.created_at,
        updated_at: data.updated_at
      };
      
      console.log('HDFC Order Status Response:', {
        order_id: mappedResponse.order_id,
        status: mappedResponse.status,
        transaction_id: mappedResponse.transaction_id,
        amount: mappedResponse.amount
      });
      
      return mappedResponse;
    } catch (error) {
      console.error('Get payment status error:', error);
      throw new Error(`Failed to get payment status: ${error instanceof Error ? error.message : 'Unknown error'}`);
    }
  }

  /**
   * Get configuration with environment variable support for URLs
   */
  private getConfig(): HDFCConfig {
    const envVar = process.env.HDFC_ENVIRONMENT || 'sandbox';
    
    // Map environment names to standard values
    // HDFC often uses 'uat' instead of 'sandbox'
    const environment = (envVar === 'uat' ? 'sandbox' : envVar) as PaymentEnvironment;
    
    // Support environment variables for URLs (as per HDFC docs)
    // Ensure URLs don't end with /session to prevent double appending
    const baseUrls = {
      sandbox: (process.env.HDFC_SANDBOX_URL || 'https://smartgatewayuat.hdfcbank.com').replace(/\/session$/, ''),
      production: (process.env.HDFC_PRODUCTION_URL || 'https://smartgateway.hdfcbank.com').replace(/\/session$/, ''),
      mock: 'http://localhost:3000'
    };
    
    // Get base app URL with fallbacks
    const appUrl = process.env.NEXT_PUBLIC_APP_URL || 'http://localhost:3000';

    return {
      apiKey: process.env.HDFC_API_KEY!,
      merchantId: process.env.HDFC_MERCHANT_ID!,
      paymentPageClientId: process.env.HDFC_PAYMENT_PAGE_CLIENT_ID || process.env.HDFC_MERCHANT_ID!,
      responseKey: process.env.HDFC_RESPONSE_KEY!,
      environment,
      baseUrl: baseUrls[environment],
      returnUrl: process.env.PAYMENT_RETURN_URL || `${appUrl}/api/payment/response`,
      successUrl: process.env.PAYMENT_SUCCESS_URL || `${appUrl}/payment/success`,
      cancelUrl: process.env.PAYMENT_CANCEL_URL || `${appUrl}/payment/cancel`
    };
  }

  /**
   * Validate configuration
   */
  private validateConfig(): void {
    if (!this.config.apiKey || !this.config.merchantId || !this.config.responseKey) {
      console.error('HDFC Configuration Missing:', {
        hasApiKey: !!this.config.apiKey,
        hasMerchantId: !!this.config.merchantId,
        hasResponseKey: !!this.config.responseKey,
        environment: this.config.environment
      });
      throw new Error('Missing HDFC configuration. Please check your environment variables: HDFC_API_KEY, HDFC_MERCHANT_ID, HDFC_RESPONSE_KEY');
    }
  }

  /**
   * Generate unique order ID with guaranteed uniqueness
   * HDFC-compatible format: ORD + timestamp + random + short UUID fragment
   * This ensures compatibility with HDFC while maintaining uniqueness
   */
  generateOrderId(): string {
    // Use crypto.randomUUID for guaranteed uniqueness
    const uuid = crypto.randomUUID().replace(/-/g, '').substring(0, 8); // Shorter UUID fragment
    const timestamp = Date.now();
    const random = Math.floor(Math.random() * 1000).toString().padStart(3, '0'); // Shorter random
    
    // HDFC-compatible format: ORD + timestamp + random + short uuid
    // This keeps the order ID shorter while maintaining uniqueness
    return `ORD${timestamp}${random}${uuid}`;
  }

  /**
   * Generate customer ID with email hash
   */
  generateCustomerId(customerEmail: string): string {
    const timestamp = Date.now();
    const emailHash = crypto.createHash('md5').update(customerEmail).digest('hex').substring(0, 8);
    return `CUST${emailHash}${timestamp}`;
  }

  /**
   * Create Basic Auth header with Base64 encoded API key
   */
  private getAuthHeader(): string {
    const credentials = Buffer.from(this.config.apiKey + ':').toString('base64');
    return `Basic ${credentials}`;
  }

  /**
   * HDFC's Exact Signature Verification Algorithm
   */
  verifySignature(params: Record<string, any>): boolean {
    try {
      const receivedSignature = params.signature;
      const signatureAlgorithm = params.signature_algorithm || 'HMAC-SHA256';
      
      if (!receivedSignature) {
        console.error('No signature found in payment response');
        return false;
      }

      // Step 1: Filter out signature and signature_algorithm from params
      const filteredParams: Record<string, any> = {};
      for (const [key, value] of Object.entries(params)) {
        if (key !== 'signature' && key !== 'signature_algorithm') {
          filteredParams[key] = value;
        }
      }
      
      // Step 2: Sort parameters alphabetically by key
      const sortedParams = Object.keys(filteredParams)
        .sort()
        .reduce((result: Record<string, any>, key) => {
          result[key] = filteredParams[key];
          return result;
        }, {});

      // Step 3: Create URL-encoded parameter string
      let paramsString = '';
      for (const key in sortedParams) {
        const encodedKey = encodeURIComponent(key);
        const encodedValue = encodeURIComponent(sortedParams[key]);
        paramsString += `${encodedKey}=${encodedValue}&`;
      }
      paramsString = paramsString.substring(0, paramsString.length - 1);

      // Step 4: URL encode the entire parameter string
      const encodedParamsString = encodeURIComponent(paramsString);

      // Step 5: HMAC-SHA256 with Response Key, output as base64
      const computedHmac = crypto
        .createHmac('sha256', this.config.responseKey)
        .update(encodedParamsString)
        .digest('base64');

      // Step 6: URL encode the computed hash
      const encodedComputedHmac = encodeURIComponent(computedHmac);

      console.log('HDFC Signature verification:', {
        receivedSignature,
        computedHmac,
        encodedComputedHmac,
        paramsString,
        encodedParamsString: encodedParamsString.substring(0, 100) + '...',
        filteredParams,
        algorithm: signatureAlgorithm,
        responseKey: this.config.responseKey ? 'present' : 'missing'
      });

      // Step 7: Compare with received signature
      const decodedReceivedSignature = decodeURIComponent(receivedSignature);
      const isValid = encodedComputedHmac === receivedSignature || 
                      computedHmac === decodedReceivedSignature;

      return isValid;
    } catch (error) {
      console.error('Signature verification error:', error);
      return false;
    }
  }

  /**
   * Validate phone number format
   */
  validatePhoneNumber(phone: string): boolean {
    // Indian mobile number validation
    const phoneRegex = /^(\+91|91|0)?[6-9]\d{9}$/;
    return phoneRegex.test(phone.replace(/\s+/g, ''));
  }

  /**
   * Parse customer name into first and last name
   */
  parseCustomerName(fullName: string): { firstName: string; lastName: string } {
    const nameParts = fullName.trim().split(' ');
    const firstName = nameParts[0] || '';
    const lastName = nameParts.slice(1).join(' ') || '';
    return { firstName, lastName };
  }

  /**
   * Create payment session
   */
  async createPaymentSession(sessionData: HDFCPaymentSession): Promise<HDFCSessionResponse> {
    this.validateConfig();

      const apiUrl = `${this.config.baseUrl}/session`;
      
    console.log('Creating HDFC payment session:', {
        apiUrl,
        environment: this.config.environment,
        orderId: sessionData.order_id,
        amount: sessionData.amount
      });

    try {
      const response = await fetch(apiUrl, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': this.getAuthHeader(),
          'x-merchantid': this.config.merchantId,
        },
        body: JSON.stringify(sessionData),
      });

      if (!response.ok) {
        const errorText = await response.text();
        console.error('HDFC API Error Details:', {
          status: response.status,
          statusText: response.statusText,
          url: apiUrl,
          errorBody: errorText,
          headers: Object.fromEntries(response.headers.entries())
        });

        // Handle specific HDFC errors
        if (response.status === 404) {
          console.error('HDFC API 404 Error - Possible issues:', {
            suggestion1: 'Check if HDFC_ENVIRONMENT is correctly set (sandbox/production)',
            suggestion2: 'Verify HDFC API endpoint URL - was double /session path',
            suggestion3: 'Confirm merchant credentials are valid',
            suggestion4: 'Consider using mock mode for development: HDFC_ENVIRONMENT=mock'
          });
        } else if (response.status === 401 || response.status === 403) {
          console.error('HDFC Authentication Error:', {
            suggestion: 'Check HDFC_API_KEY and HDFC_MERCHANT_ID credentials'
          });
        }

        throw new Error(`HDFC API Error: ${response.status} ${response.statusText} ${errorText || '(empty response)'}`);
      }

      const data: HDFCSessionResponse = await response.json();
      
      console.log('HDFC Session Response:', data);
      
      // Handle undefined session_id in response
      if (!data.session_id && !data.redirect_url) {
        console.warn('HDFC response missing session_id and redirect_url');
      }

      return data;
    } catch (error) {
      console.error('Create payment session error:', error);
      
      // If this is a network or API error, suggest mock mode for development
      if (error instanceof Error && (error.message.includes('404') || error.message.includes('fetch'))) {
        console.log('💡 Development tip: Set HDFC_ENVIRONMENT=mock in your .env.local for testing');
      }
      
      throw new Error(`Failed to create payment session: ${error instanceof Error ? error.message : 'Unknown error'}`);
    }
  }

  /**
   * Process refund
   */
  async processRefund(refundData: HDFCRefundRequest): Promise<HDFCRefundResponse> {
    this.validateConfig();

    const refundRefNo = `REF${Date.now()}${Math.floor(Math.random() * 1000)}`;

    try {
      const payload = {
        ...refundData,
        refund_ref_no: refundRefNo,
        merchant_id: this.config.merchantId,
      };

      const response = await fetch(`${this.config.baseUrl}/refund`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': this.getAuthHeader(),
          'x-merchantid': this.config.merchantId,
        },
        body: JSON.stringify(payload),
      });

      if (!response.ok) {
        const errorText = await response.text();
        throw new Error(`HDFC API Error: ${response.status} - ${errorText}`);
      }

      const data: HDFCRefundResponse = await response.json();
      return data;
    } catch (error) {
      console.error('Process refund error:', error);
      throw new Error(`Failed to process refund: ${error instanceof Error ? error.message : 'Unknown error'}`);
    }
  }

  /**
   * Verify webhook signature
   */
  verifyWebhookSignature(event: HDFCWebhookEvent): boolean {
    return this.verifySignature(event as any);
  }

  /**
   * Mock payment session for development
   */
  async createMockPaymentSession(sessionData: HDFCPaymentSession): Promise<HDFCSessionResponse> {
    console.log('Creating mock payment session:', sessionData);
    
    // Simulate API delay
    await new Promise(resolve => setTimeout(resolve, 1000));
    
    return {
      session_id: `mock_session_${Date.now()}`,
      redirect_url: `${this.config.successUrl}?order_id=${sessionData.order_id}&mock=true`,
      status: 'success',
      message: 'Mock payment session created successfully'
    };
  }
}

export const hdfcPaymentService = new HDFCPaymentService();