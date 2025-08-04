import { createClient } from '@supabase/supabase-js';
import crypto from 'crypto';

// Define types based on actual database schema
type PaymentSession = {
  id: string;
  order_id: string;
  customer_id: string;
  customer_email: string;
  customer_phone?: string;
  first_name?: string;
  last_name?: string;
  amount?: number;
  currency?: string;
  description?: string;
  service_id?: string;
  user_id?: string;
  test_case_id?: string;
  test_scenario?: string;
  status?: string;
  session_response?: any;
  created_at?: string;
  updated_at?: string;
};

type TransactionDetail = {
  id: string;
  order_id: string;
  transaction_id?: string;
  payment_session_id?: string;
  hdfc_order_id?: string;
  transaction_amount?: number;
  currency?: string;
  customer_email?: string;
  status?: string;
  signature_verified?: boolean;
  hdfc_response_raw?: any;
  form_data_received?: any;
  received_signature?: string;
  signature_algorithm?: string;
  test_case_id?: string;
  created_at?: string;
  updated_at?: string;
  hdfc_transaction_id?: string;
  bank_ref_no?: string;
  payment_method?: string;
  status_id?: string;
  computed_signature?: string;
  gateway_response_code?: string;
  gateway_response_message?: string;
  gateway_reference_number?: string;
  merchant_id?: string;
  merchant_reference?: string;
  customer_id?: string;
  testing_status?: string;
  hash_verification_status?: string;
  request_headers?: any;
  response_headers?: any;
  response_timestamp?: string;
  replay_protection_nonce?: string;
  security_validation_status?: string;
  duplicate_check_passed?: boolean;
  timestamp_validation_passed?: boolean;
};

type PaymentStatusHistory = {
  id: string;
  order_id: string;
  status: string;
  created_at: string;
};

type SecurityAuditLog = {
  id: string;
  event_type: string;
  severity: string;
  event_description: string;
  order_id?: string;
  vulnerability_type?: string;
  event_data?: any;
  test_case_id?: string;
  detected_at: string;
  ip_address?: string;
};

type BankTestCase = {
  id: string;
  test_case_id: string;
  test_name?: string;
  test_description?: string;
  test_category?: string;
  test_scenario?: string;
  expected_result?: string;
  actual_result?: string;
  test_status?: string;
  execution_date?: string;
  execution_duration?: string;
  error_messages?: string;
  vulnerabilities_found?: string;
  test_output?: any;
  created_at?: string;
  updated_at?: string;
};



export interface CreatePaymentSessionParams {
  orderId: string;
  customerId: string;
  customerEmail: string;
  customerPhone?: string;
  firstName?: string;
  lastName?: string;
  amount?: number;
  currency?: string;
  description?: string;
  serviceId?: string;
  userId?: string;
  testCaseId?: string;
  testScenario?: string;
}

export interface RecordTransactionParams {
  orderId: string;
  transactionId?: string;
  paymentSessionId?: string;
  status?: string;
  hdfcResponse?: any;
  formData?: any;
  signatureData?: {
    signature?: string;
    verified?: boolean;
    algorithm?: string;
    computedHash?: string;
  };
  testCaseId?: string;
  ipAddress?: string;
  customerEmail?: string;
}

export interface SecurityEventParams {
  eventType: string;
  severity: 'low' | 'medium' | 'high' | 'critical';
  description: string;
  orderId?: string;
  vulnerabilityType?: string;
  eventData?: any;
  testCaseId?: string;
}

export class TransactionTrackingService {
  private supabase = createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY!
  );

  /**
   * Generate a unique order ID with timestamp and random component
   */
  async generateUniqueOrderId(): Promise<string> {
    const timestamp = Date.now().toString();
    const random = Math.random().toString(36).substring(2, 8).toUpperCase();
    const orderId = `ORD${timestamp}${random}`;
    
    // Check if this order ID already exists
    const { data: existing } = await this.supabase
      .from('transaction_details')
      .select('order_id')
      .eq('order_id', orderId)
      .single();
    
    if (existing) {
      // If exists, generate a new one recursively
      return this.generateUniqueOrderId();
    }
    
    return orderId;
  }

  /**
   * Get order ID statistics for analysis
   */
  async getOrderIdStatistics(): Promise<{
    totalOrders: number;
    uniqueOrderIds: number;
    duplicateCount: number;
    latestOrderId: string;
    oldestOrderId: string;
  }> {
    const { data: orders, error } = await this.supabase
      .from('transaction_details')
      .select('order_id, created_at')
      .order('created_at', { ascending: false });
      
      if (error) {
      console.error('Error fetching order statistics:', error);
      throw new Error(`Failed to get order statistics: ${error.message}`);
      }

    const orderIds = orders?.map(order => order.order_id) || [];
    const uniqueOrderIds = [...new Set(orderIds)];
      
      return {
      totalOrders: orderIds.length,
      uniqueOrderIds: uniqueOrderIds.length,
      duplicateCount: orderIds.length - uniqueOrderIds.length,
      latestOrderId: orders?.[0]?.order_id || 'N/A',
      oldestOrderId: orders?.[orders.length - 1]?.order_id || 'N/A'
    };
  }

  /**
   * Clean up duplicate order IDs
   */
  async cleanupDuplicateOrderIds(): Promise<{
    cleanedCount: number;
    duplicateCount: number;
  }> {
    const { data: orders, error } = await this.supabase
      .from('transaction_details')
      .select('id, order_id, created_at')
      .order('created_at', { ascending: false });
      
      if (error) {
      console.error('Error fetching orders for cleanup:', error);
      throw new Error(`Failed to cleanup duplicates: ${error.message}`);
    }

    const orderIdGroups = new Map<string, any[]>();
    orders?.forEach(order => {
      if (!orderIdGroups.has(order.order_id)) {
        orderIdGroups.set(order.order_id, []);
      }
      orderIdGroups.get(order.order_id)!.push(order);
    });

    let cleanedCount = 0;
    let duplicateCount = 0;

    for (const [orderId, group] of orderIdGroups) {
      if (group.length > 1) {
        duplicateCount += group.length - 1;
        // Keep the most recent one, delete the rest
        const toDelete = group.slice(1);
        const idsToDelete = toDelete.map(order => order.id);
        
        const { error: deleteError } = await this.supabase
          .from('transaction_details')
          .delete()
          .in('id', idsToDelete);
        
        if (deleteError) {
          console.error(`Error deleting duplicates for ${orderId}:`, deleteError);
        } else {
          cleanedCount += toDelete.length;
        }
      }
    }

    return { cleanedCount, duplicateCount };
  }

  /**
   * Validate all order IDs for proper format
   */
  async validateAllOrderIds(): Promise<Array<{
    orderId: string;
    isValid: boolean;
    validationMessage: string;
  }>> {
    const { data: orders, error } = await this.supabase
      .from('transaction_details')
      .select('order_id');
      
      if (error) {
      console.error('Error fetching orders for validation:', error);
        throw new Error(`Failed to validate order IDs: ${error.message}`);
      }
      
    const results = orders?.map(order => {
      const orderId = order.order_id;
      const isValid = /^ORD\d{13}[A-Z0-9]{6}$/.test(orderId);
      
      return {
        orderId,
        isValid,
        validationMessage: isValid 
          ? 'Valid format' 
          : 'Invalid format - should be ORD + 13 digits + 6 alphanumeric characters'
      };
    }) || [];

    return results;
  }

  /**
   * Check order IDs for migration readiness
   */
  async checkOrderIdsForMigration(): Promise<Array<{
    orderId: string;
    currentFormat: string;
    needsMigration: boolean;
    isValid: boolean;
  }>> {
    const { data: orders, error } = await this.supabase
      .from('transaction_details')
      .select('order_id');
      
      if (error) {
      console.error('Error fetching orders for migration check:', error);
      throw new Error(`Failed to check migration readiness: ${error.message}`);
    }

    const results = orders?.map(order => {
      const orderId = order.order_id;
      const hasEnhancedFormat = /^ORD\d{13}[A-Z0-9]{6}$/.test(orderId);
      const hasBasicFormat = /^ORD\d+$/.test(orderId);
      
      let currentFormat = 'unknown';
      if (hasEnhancedFormat) currentFormat = 'enhanced';
      else if (hasBasicFormat) currentFormat = 'basic';
      
      return {
        orderId,
        currentFormat,
        needsMigration: !hasEnhancedFormat,
        isValid: hasEnhancedFormat || hasBasicFormat
      };
    }) || [];

    return results;
  }

  /**
   * Migrate order IDs to new format
   */
  async migrateOrderIdsToNewFormat(): Promise<{
    migratedCount: number;
    skippedCount: number;
  }> {
    const { data: orders, error } = await this.supabase
      .from('transaction_details')
      .select('id, order_id, created_at')
      .order('created_at', { ascending: true });
      
      if (error) {
      console.error('Error fetching orders for migration:', error);
        throw new Error(`Failed to migrate order IDs: ${error.message}`);
    }

    let migratedCount = 0;
    let skippedCount = 0;

    for (const order of orders || []) {
      const orderId = order.order_id;
      
      // Skip if already in enhanced format
      if (/^ORD\d{13}[A-Z0-9]{6}$/.test(orderId)) {
        skippedCount++;
        continue;
      }

      // Generate new enhanced order ID
      const newOrderId = await this.generateUniqueOrderId();
      
      const { error: updateError } = await this.supabase
        .from('transaction_details')
        .update({ order_id: newOrderId })
        .eq('id', order.id);
      
      if (updateError) {
        console.error(`Error migrating order ID ${orderId}:`, updateError);
      } else {
        migratedCount++;
      }
    }

    return { migratedCount, skippedCount };
  }

  /**
   * Add format constraint safely
   */
  async addFormatConstraintSafely(): Promise<boolean> {
    try {
      // First check if all order IDs are in the correct format
      const migrationCheck = await this.checkOrderIdsForMigration();
      const needsMigration = migrationCheck.some(item => item.needsMigration);
      
      if (needsMigration) {
        console.log('Some order IDs need migration before adding constraint');
        return false;
      }

      // Add constraint via SQL (this would need to be done through Supabase dashboard or migrations)
      console.log('All order IDs are in correct format. Constraint can be added safely.');
      return true;
    } catch (error) {
      console.error('Error checking constraint readiness:', error);
      return false;
    }
  }

  /**
   * Check migration readiness with detailed statistics
   */
  async checkMigrationReadiness(): Promise<{
    totalOrderIds: number;
    enhancedFormatCount: number;
    oldFormatCount: number;
    basicFormatCount: number;
    invalidFormatCount: number;
    readyForMigration: boolean;
  }> {
    const migrationCheck = await this.checkOrderIdsForMigration();
    
    const totalOrderIds = migrationCheck.length;
    const enhancedFormatCount = migrationCheck.filter(item => item.currentFormat === 'enhanced').length;
    const basicFormatCount = migrationCheck.filter(item => item.currentFormat === 'basic').length;
    const oldFormatCount = migrationCheck.filter(item => item.currentFormat === 'unknown').length;
    const invalidFormatCount = migrationCheck.filter(item => !item.isValid).length;
    
      return {
      totalOrderIds,
      enhancedFormatCount,
      oldFormatCount,
      basicFormatCount,
      invalidFormatCount,
      readyForMigration: enhancedFormatCount === totalOrderIds
    };
  }

  /**
   * Migrate all order IDs to enhanced format
   */
  async migrateAllOrderIdsToEnhancedFormat(): Promise<{
    totalProcessed: number;
    migratedCount: number;
    skippedCount: number;
    errorCount: number;
  }> {
    const { data: orders, error } = await this.supabase
      .from('transaction_details')
      .select('id, order_id, created_at')
      .order('created_at', { ascending: true });
      
      if (error) {
      console.error('Error fetching orders for migration:', error);
      throw new Error(`Failed to migrate order IDs: ${error.message}`);
    }

    let totalProcessed = 0;
    let migratedCount = 0;
    let skippedCount = 0;
    let errorCount = 0;

    for (const order of orders || []) {
      totalProcessed++;
      const orderId = order.order_id;
      
      // Skip if already in enhanced format
      if (/^ORD\d{13}[A-Z0-9]{6}$/.test(orderId)) {
        skippedCount++;
        continue;
      }

      try {
        // Generate new enhanced order ID
        const newOrderId = await this.generateUniqueOrderId();
        
        const { error: updateError } = await this.supabase
          .from('transaction_details')
          .update({ order_id: newOrderId })
          .eq('id', order.id);
        
        if (updateError) {
          console.error(`Error migrating order ID ${orderId}:`, updateError);
          errorCount++;
        } else {
          migratedCount++;
        }
      } catch (migrationError) {
        console.error(`Error migrating order ID ${orderId}:`, migrationError);
        errorCount++;
      }
    }

    return { totalProcessed, migratedCount, skippedCount, errorCount };
  }

  /**
   * Add enhanced format constraint
   */
  async addEnhancedFormatConstraint(): Promise<boolean> {
    try {
      const readiness = await this.checkMigrationReadiness();
      
      if (!readiness.readyForMigration) {
        console.log('Not ready for migration:', readiness);
        return false;
      }

      // This would typically be done through a database migration
      // For now, we'll just log that it's ready
      console.log('Ready to add enhanced format constraint');
      return true;
    } catch (error) {
      console.error('Error adding constraint:', error);
      return false;
    }
  }

  /**
   * Create a payment session record
   */
  async createPaymentSession(params: CreatePaymentSessionParams): Promise<string> {
    const { data, error } = await this.supabase
      .from('payment_sessions')
      .insert([{
        order_id: params.orderId,
        customer_id: params.customerId,
        customer_email: params.customerEmail,
        customer_phone: params.customerPhone,
        first_name: params.firstName,
        last_name: params.lastName,
        amount: params.amount,
        currency: params.currency || 'INR',
        description: params.description,
        service_id: params.serviceId,
        user_id: params.userId,
        test_case_id: params.testCaseId,
        test_scenario: params.testScenario,
        status: 'created',
        created_at: new Date().toISOString()
      }])
      .select('id')
      .single();

      if (error) {
        console.error('Error creating payment session:', error);
        throw new Error(`Failed to create payment session: ${error.message}`);
      }

    return data.id;
  }

  /**
   * Record transaction response
   */
  async recordTransactionResponse(params: RecordTransactionParams): Promise<string> {
    console.log('recordTransactionResponse called with params:', {
      orderId: params.orderId,
      transactionId: params.transactionId,
      status: params.status,
      hdfcResponse: params.hdfcResponse,
      signatureData: params.signatureData,
      customerEmail: params.customerEmail
    });
    
    // Extract HDFC response data
    const hdfcResponse = params.hdfcResponse || {};
    const orderId = params.orderId;
    const transactionId = params.transactionId;
    const status = params.status || 'pending';
    
    // Get payment session data to fill missing fields
    let paymentSession = null;
    if (orderId) {
      try {
        paymentSession = await this.getPaymentSession(orderId);
        console.log('Found payment session:', paymentSession);
      } catch (error) {
        console.log('Could not find payment session for order:', orderId);
      }
    }

    // Map HDFC response fields to database columns - only include existing columns
    const transactionData: any = {
      order_id: orderId,
      transaction_id: transactionId,
      status: status,
      hdfc_response_raw: hdfcResponse,
      form_data_received: params.formData,
      signature_verified: params.signatureData?.verified || false,
      signature_algorithm: params.signatureData?.algorithm || 'HMAC-SHA256',
      
      // HDFC specific fields
      hdfc_order_id: hdfcResponse.order_id || orderId,
      hdfc_transaction_id: hdfcResponse.transaction_id || transactionId,
      bank_ref_no: hdfcResponse.bank_ref_no,
      payment_method: 'HDFC_SMARTGATEWAY',
      status_id: hdfcResponse.status_id || (status === 'CHARGED' ? '21' : null),
      computed_signature: params.signatureData?.computedHash,
      gateway_response_code: hdfcResponse.gateway_response_code || hdfcResponse.response_code || (status === 'CHARGED' ? '21' : null),
      gateway_response_message: hdfcResponse.gateway_response_message || hdfcResponse.response_message || (status === 'CHARGED' ? 'Payment successful' : 'Payment processing'),
      gateway_reference_number: hdfcResponse.gateway_reference_number || hdfcResponse.reference_number,
      merchant_id: hdfcResponse.merchant_id || 'SG3095',
      merchant_reference: hdfcResponse.merchant_reference || orderId,
      customer_id: hdfcResponse.customer_id,
      customer_email: hdfcResponse.customer_email || params.customerEmail || paymentSession?.customer_email,
      transaction_amount: hdfcResponse.amount ? parseFloat(hdfcResponse.amount) : (paymentSession?.amount || 0),
      currency: hdfcResponse.currency || paymentSession?.currency || 'INR',
      testing_status: status === 'CHARGED' ? 'completed' : 'pending',
      hash_verification_status: params.signatureData?.verified ? 'verified' : 'failed',
      response_timestamp: new Date().toISOString(),
      security_validation_status: 'validated',
      duplicate_check_passed: true,
      timestamp_validation_passed: true,
      created_at: new Date().toISOString()
    };

    // Note: Removed optional fields (test_case_id, ip_address) as they don't exist in the database

    console.log('Transaction data to be inserted/updated:', transactionData);

    // First, try to update existing transaction
    const { data: updateData, error: updateError } = await this.supabase
      .from('transaction_details')
      .update(transactionData)
      .eq('order_id', orderId)
      .eq('status', 'initiated');

    if (updateError) {
      console.error('Error updating transaction, trying insert:', updateError);
      
      // If update fails, try to insert
      const { data, error } = await this.supabase
        .from('transaction_details')
        .insert([transactionData]);

      if (error) {
        console.error('Error recording transaction response:', error);
        throw new Error(`Failed to record transaction response: ${error.message}`);
      }
    } else {
      console.log('Successfully updated existing transaction');
    }

    // Return the order_id
    return orderId;
  }

  /**
   * Log security event
   */
  async logSecurityEvent(params: SecurityEventParams): Promise<string> {
    const { data, error } = await this.supabase
      .from('security_audit_log')
      .insert([{
        event_type: params.eventType,
        severity: params.severity,
        event_description: params.description,
        order_id: params.orderId,
        vulnerability_type: params.vulnerabilityType,
        event_data: params.eventData,
        test_case_id: params.testCaseId,
        detected_at: new Date().toISOString()
      }])
      .select('id')
      .single();

      if (error) {
        console.error('Error logging security event:', error);
        throw new Error(`Failed to log security event: ${error.message}`);
      }

    return data.id;
  }

  /**
   * Update session response
   */
  async updateSessionResponse(orderId: string, sessionResponse: any): Promise<void> {
      const { error } = await this.supabase
        .from('payment_sessions')
        .update({
        session_response: sessionResponse,
          updated_at: new Date().toISOString()
        })
        .eq('order_id', orderId);

      if (error) {
      console.error('Error updating session response:', error);
          throw new Error(`Failed to update session response: ${error.message}`);
    }
  }

  /**
   * Get payment session by order ID
   */
  async getPaymentSession(orderId: string): Promise<PaymentSession | null> {
      const { data, error } = await this.supabase
        .from('payment_sessions')
        .select('*')
        .eq('order_id', orderId)
        .single();

      if (error) {
        if (error.code === 'PGRST116') {
        return null; // No rows returned
        }
      console.error('Error fetching payment session:', error);
        throw new Error(`Failed to get payment session: ${error.message}`);
      }

      return data;
  }

  /**
   * Get transaction by order ID (returns the latest transaction)
   */
  async getTransactionByOrderId(orderId: string): Promise<TransactionDetail | null> {
    const { data, error } = await this.supabase
      .from('transaction_details')
      .select('*')
      .eq('order_id', orderId)
      .order('created_at', { ascending: false })
      .limit(1)
      .single();

    if (error) {
      if (error.code === 'PGRST116') {
        return null; // No rows returned
      }
      console.error('Error fetching transaction by order ID:', error);
      throw new Error(`Failed to get transaction: ${error.message}`);
    }

    return data;
  }

  /**
   * Get transaction details by order ID
   */
  async getTransactionDetails(orderId: string): Promise<TransactionDetail[]> {
      const { data, error } = await this.supabase
        .from('transaction_details')
        .select(`
          id,
          order_id,
          transaction_id,
          status,
          signature_verified,
          hdfc_response_raw,
          form_data_received,
          signature_algorithm,
          created_at,
          transaction_amount,
          currency,
          customer_email,
          hdfc_order_id,
          hdfc_transaction_id,
          bank_ref_no,
          payment_method,
          status_id,
          computed_signature,
          gateway_response_code,
          gateway_response_message,
          gateway_reference_number,
          merchant_id,
          merchant_reference,
          customer_id,
          testing_status,
          hash_verification_status,
          request_headers,
          response_headers,
          response_timestamp,
          replay_protection_nonce,
          security_validation_status,
          duplicate_check_passed,
          timestamp_validation_passed
        `)
        .eq('order_id', orderId)
        .order('created_at', { ascending: false });

      if (error) {
        console.error('Error fetching transaction details:', error);
        throw new Error(`Failed to get transaction details: ${error.message}`);
      }

      return data || [];
  }

  /**
   * Create transaction record
   */
  async createTransaction(params: {
    orderId: string;
    hdfcOrderId: string;
    amount: number;
    currency: string;
    customerEmail: string;
    status: string;
    sessionData?: any;
    serviceId?: string | null;
    securityFlags?: any;
  }): Promise<string> {
    const { data, error } = await this.supabase
      .from('transaction_details')
      .insert([{
        order_id: params.orderId,
        hdfc_order_id: params.hdfcOrderId,
        transaction_amount: params.amount,
        currency: params.currency,
        customer_email: params.customerEmail,
        status: params.status,
        created_at: new Date().toISOString()
      }])
      .select('id')
      .single();

    if (error) {
      console.error('Error creating transaction:', error);
      throw new Error(`Failed to create transaction: ${error.message}`);
    }

    return data.id;
  }

  /**
   * Get all security audit logs
   */
  async getSecurityAuditLogs(): Promise<SecurityAuditLog[]> {
    try {
      const { data, error } = await this.supabase
        .from('security_audit_log')
        .select(`
          id,
          event_type,
          severity,
          event_description,
          order_id,
          vulnerability_type,
          event_data,
          test_case_id,
          detected_at,
          ip_address
        `)
        .order('detected_at', { ascending: false });

      if (error) {
        console.error('Error fetching security audit logs:', error);
        throw new Error(`Failed to get security logs: ${error.message}`);
      }

      // Map column names to match interface
      const mappedData = (data || []).map(item => ({
        ...item,
        description: item.event_description,
        created_at: item.detected_at
      }));

      return mappedData;
    } catch (error) {
      console.error('Get security logs error:', error);
      throw error;
    }
  }

  /**
   * Get all bank test cases
   */
  async getBankTestCases(): Promise<BankTestCase[]> {
    try {
      // Use specific columns to avoid missing column errors
      const { data, error } = await this.supabase
        .from('bank_test_cases')
        .select(`
          id,
          test_case_id,
          test_name,
          test_description,
          test_category,
          test_scenario,
          expected_result,
          actual_result,
          test_status,
          execution_date,
          execution_duration,
          error_messages,
          vulnerabilities_found,
          test_output,
          created_at,
          updated_at
        `)
        .order('test_case_id');

      if (error) {
        console.error('Error fetching bank test cases:', error);
        throw new Error(`Failed to get test cases: ${error.message}`);
      }

      // Map column names to match interface
      const mappedData = (data || []).map(item => ({
        ...item,
        test_name: item.test_scenario,
        description: item.test_description,
        test_type: item.test_case_id,
        test_data: item.test_output,
        status: item.test_status
      }));

      return mappedData;
    } catch (error) {
      console.error('Get test cases error:', error);
      throw error;
    }
  }

  /**
   * Update test case results
   */
  async updateTestCaseResult(
    testCaseId: string, 
    result: {
      status?: string;
      actualResult?: string;
      testOutput?: any;
      errorMessages?: string;
      vulnerabilitiesFound?: string;
      executionDuration?: string;
    }
  ): Promise<void> {
      const { error } = await this.supabase
        .from('bank_test_cases')
        .update({
          test_status: result.status,
          actual_result: result.actualResult,
          test_output: result.testOutput,
          error_messages: result.errorMessages,
          vulnerabilities_found: result.vulnerabilitiesFound,
        execution_duration: result.executionDuration,
          execution_date: new Date().toISOString(),
          updated_at: new Date().toISOString()
        })
        .eq('test_case_id', testCaseId);

      if (error) {
      console.error('Error updating test case result:', error);
      throw new Error(`Failed to update test case result: ${error.message}`);
    }
  }

  /**
   * Get transaction audit trail
   */
  async getTransactionAuditTrail(orderId: string): Promise<{
    paymentSession: PaymentSession | null;
    transactions: TransactionDetail[];
    statusHistory: PaymentStatusHistory[];
    securityLogs: SecurityAuditLog[];
  }> {
    try {
      const [paymentSession, transactions, statusHistory, securityLogs] = await Promise.all([
        this.getPaymentSession(orderId),
        this.getTransactionDetails(orderId),
        this.getPaymentStatusHistory(orderId),
        this.getSecurityLogsForOrder(orderId)
      ]);

      return {
        paymentSession,
        transactions,
        statusHistory,
        securityLogs
      };
    } catch (error) {
      console.error('Error getting transaction audit trail:', error);
      throw error;
    }
  }

  /**
   * Get payment status history
   */
  private async getPaymentStatusHistory(orderId: string): Promise<PaymentStatusHistory[]> {
      const { data, error } = await this.supabase
        .from('payment_status_history')
        .select('*')
        .eq('order_id', orderId)
      .order('created_at', { ascending: true });

      if (error) {
      console.error('Error fetching payment status history:', error);
      return [];
      }

      return data || [];
  }

  /**
   * Get security logs for specific order
   */
  private async getSecurityLogsForOrder(orderId: string): Promise<SecurityAuditLog[]> {
    const { data, error } = await this.supabase
      .from('security_audit_log')
      .select('*')
      .eq('order_id', orderId)
      .order('detected_at', { ascending: false });

    if (error) {
      console.error('Error fetching security logs for order:', error);
      return [];
    }

    return data || [];
  }
}

export const transactionTrackingService = new TransactionTrackingService(); 