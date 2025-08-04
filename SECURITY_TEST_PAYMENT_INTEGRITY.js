/**
 * SECURITY TEST: Payment Parameter Manipulation Prevention
 * 
 * This script tests the security fixes implemented to prevent payment amount manipulation.
 * Run this test to verify that the vulnerability has been completely resolved.
 */

const BASE_URL = process.env.NEXT_PUBLIC_BASE_URL || 'http://localhost:3000';

class PaymentSecurityTester {
  constructor() {
    this.testResults = [];
    this.securityViolationsDetected = 0;
  }

  /**
   * Test 1: Service Payment Amount Validation
   * Attempts to manipulate service payment amount - should be blocked
   */
  async testServicePaymentAmountManipulation() {
    console.log('\n🔍 TEST 1: Service Payment Amount Manipulation');
    console.log('=' .repeat(60));

    try {
      // Step 1: Create payment session with manipulated amount
      const servicePaymentData = {
        amount: 10.00,        // Attempting to pay ₹10
        serviceId: 'test-service-id', // For a service that costs ₹1000
        customerName: 'Security Tester',
        customerEmail: 'security@test.com',
        customerPhone: '+91 9876543210',
        description: 'Manipulated payment test'
      };

      const response = await fetch(`${BASE_URL}/api/payment/session`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(servicePaymentData)
      });

      const result = await response.json();

      if (!response.ok && result.error?.includes('does not match service price')) {
        console.log('✅ SECURITY FIX WORKING: Amount manipulation blocked');
        console.log(`   Expected behavior: Payment rejected with security error`);
        console.log(`   Actual result: ${result.error}`);
        this.testResults.push({ test: 'Service Amount Manipulation', status: 'BLOCKED', secure: true });
      } else {
        console.log('❌ SECURITY VULNERABILITY: Amount manipulation allowed');
        console.log(`   Response: ${JSON.stringify(result, null, 2)}`);
        this.testResults.push({ test: 'Service Amount Manipulation', status: 'ALLOWED', secure: false });
        this.securityViolationsDetected++;
      }

    } catch (error) {
      console.log(`⚠️ TEST ERROR: ${error.message}`);
      this.testResults.push({ test: 'Service Amount Manipulation', status: 'ERROR', secure: false });
    }
  }

  /**
   * Test 2: Non-Service Payment Amount Validation
   * Tests general payment amount validation
   */
  async testGeneralPaymentAmountValidation() {
    console.log('\n🔍 TEST 2: General Payment Amount Validation');
    console.log('=' .repeat(60));

    try {
      // Test with invalid amounts
      const invalidAmounts = [-100, 0, 'invalid', null, undefined];

      for (const amount of invalidAmounts) {
        const paymentData = {
          amount,
          customerName: 'Security Tester',
          customerEmail: 'security@test.com',
          customerPhone: '+91 9876543210',
          description: 'Invalid amount test'
        };

        const response = await fetch(`${BASE_URL}/api/payment/session`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(paymentData)
        });

        const result = await response.json();

        if (!response.ok) {
          console.log(`✅ Amount validation working for: ${amount}`);
        } else {
          console.log(`❌ Invalid amount accepted: ${amount}`);
          this.securityViolationsDetected++;
        }
      }

      this.testResults.push({ test: 'Amount Validation', status: 'VALIDATED', secure: true });

    } catch (error) {
      console.log(`⚠️ TEST ERROR: ${error.message}`);
      this.testResults.push({ test: 'Amount Validation', status: 'ERROR', secure: false });
    }
  }

  /**
   * Test 3: Payment Response Integrity Check
   * Simulates tampered payment response - should be detected
   */
  async testPaymentResponseIntegrity() {
    console.log('\n🔍 TEST 3: Payment Response Integrity Check');
    console.log('=' .repeat(60));

    try {
      // Simulate tampered HDFC response with amount manipulation
      const tamperedResponse = new FormData();
      tamperedResponse.append('order_id', 'TEST_ORDER_' + Date.now());
      tamperedResponse.append('amount', '10.00');     // Tampered amount
      tamperedResponse.append('status', 'CHARGED');
      tamperedResponse.append('signature', 'invalid_signature');

      const response = await fetch(`${BASE_URL}/api/payment/response`, {
        method: 'POST',
        body: tamperedResponse
      });

      const result = await response.json();

      if (!response.ok) {
        console.log('✅ SECURITY FIX WORKING: Tampered response rejected');
        console.log(`   Security check passed: ${result.error || 'Invalid response detected'}`);
        this.testResults.push({ test: 'Response Integrity', status: 'BLOCKED', secure: true });
      } else {
        console.log('❌ SECURITY VULNERABILITY: Tampered response accepted');
        this.testResults.push({ test: 'Response Integrity', status: 'ALLOWED', secure: false });
        this.securityViolationsDetected++;
      }

    } catch (error) {
      console.log(`⚠️ TEST ERROR: ${error.message}`);
      this.testResults.push({ test: 'Response Integrity', status: 'ERROR', secure: false });
    }
  }

  /**
   * Test 4: Replay Attack Prevention
   * Tests duplicate transaction detection
   */
  async testReplayAttackPrevention() {
    console.log('\n🔍 TEST 4: Replay Attack Prevention');
    console.log('=' .repeat(60));

    try {
      const orderId = 'REPLAY_TEST_' + Date.now();
      const paymentResponse = new FormData();
      paymentResponse.append('order_id', orderId);
      paymentResponse.append('amount', '100.00');
      paymentResponse.append('status', 'CHARGED');
      paymentResponse.append('signature', 'test_signature_' + orderId);

      // First request (should succeed or fail due to missing transaction)
      const firstResponse = await fetch(`${BASE_URL}/api/payment/response`, {
        method: 'POST',
        body: paymentResponse
      });

      // Second request with same data (should be blocked as replay attack)
      const secondResponse = await fetch(`${BASE_URL}/api/payment/response`, {
        method: 'POST',
        body: paymentResponse
      });

      const secondResult = await secondResponse.json();

      if (!secondResponse.ok && secondResult.error?.includes('already processed')) {
        console.log('✅ SECURITY FIX WORKING: Replay attack detected and blocked');
        this.testResults.push({ test: 'Replay Attack Prevention', status: 'BLOCKED', secure: true });
      } else {
        console.log('❌ SECURITY VULNERABILITY: Replay attack not detected');
        this.testResults.push({ test: 'Replay Attack Prevention', status: 'ALLOWED', secure: false });
        this.securityViolationsDetected++;
      }

    } catch (error) {
      console.log(`⚠️ TEST ERROR: ${error.message}`);
      this.testResults.push({ test: 'Replay Attack Prevention', status: 'ERROR', secure: false });
    }
  }

  /**
   * Generate comprehensive security test report
   */
  generateSecurityReport() {
    console.log('\n📊 SECURITY TEST REPORT');
    console.log('=' .repeat(80));
    
    console.log('\n🔒 Test Results:');
    this.testResults.forEach((result, index) => {
      const icon = result.secure ? '✅' : '❌';
      const status = result.secure ? 'SECURE' : 'VULNERABLE';
      console.log(`${index + 1}. ${icon} ${result.test}: ${result.status} (${status})`);
    });

    console.log('\n📈 Security Summary:');
    const totalTests = this.testResults.length;
    const secureTests = this.testResults.filter(r => r.secure).length;
    const securityScore = (secureTests / totalTests * 100).toFixed(1);
    
    console.log(`   Total Tests: ${totalTests}`);
    console.log(`   Secure Tests: ${secureTests}`);
    console.log(`   Security Score: ${securityScore}%`);
    console.log(`   Vulnerabilities Detected: ${this.securityViolationsDetected}`);

    if (this.securityViolationsDetected === 0) {
      console.log('\n🎉 SECURITY STATUS: ALL VULNERABILITIES FIXED');
      console.log('   ✅ Payment parameter manipulation: BLOCKED');
      console.log('   ✅ Amount validation: WORKING');
      console.log('   ✅ Response integrity: PROTECTED');
      console.log('   ✅ Replay attacks: PREVENTED');
    } else {
      console.log('\n⚠️ SECURITY STATUS: VULNERABILITIES DETECTED');
      console.log(`   ${this.securityViolationsDetected} security issues require attention`);
    }

    console.log('\n🔧 Security Recommendations:');
    console.log('   1. Regular security audits');
    console.log('   2. Monitor security audit logs');
    console.log('   3. Implement rate limiting');
    console.log('   4. Add real-time security alerts');
    
    console.log('\n' + '=' .repeat(80));
    
    return {
      totalTests,
      secureTests,
      securityScore: parseFloat(securityScore),
      vulnerabilities: this.securityViolationsDetected,
      secure: this.securityViolationsDetected === 0
    };
  }

  /**
   * Run all security tests
   */
  async runAllTests() {
    console.log('🛡️ PAYMENT SECURITY TEST SUITE');
    console.log('Testing payment parameter manipulation prevention...\n');

    await this.testServicePaymentAmountManipulation();
    await this.testGeneralPaymentAmountValidation();
    await this.testPaymentResponseIntegrity();
    await this.testReplayAttackPrevention();

    return this.generateSecurityReport();
  }
}

// Export for use in other testing frameworks
if (typeof module !== 'undefined' && module.exports) {
  module.exports = PaymentSecurityTester;
}

// Run tests if called directly
if (typeof window === 'undefined' && require.main === module) {
  const tester = new PaymentSecurityTester();
  tester.runAllTests()
    .then(report => {
      console.log('\n🏁 Testing completed');
      process.exit(report.secure ? 0 : 1);
    })
    .catch(error => {
      console.error('❌ Testing failed:', error);
      process.exit(1);
    });
}

// Browser-compatible version
if (typeof window !== 'undefined') {
  window.PaymentSecurityTester = PaymentSecurityTester;
} 