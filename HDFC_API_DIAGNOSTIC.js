/**
 * HDFC API Diagnostic Tool
 * 
 * This script helps diagnose HDFC API connectivity issues
 * Run this to check if HDFC sandbox is responding
 */

const https = require('https');
const { URL } = require('url');

class HDFCDiagnostic {
  constructor() {
    this.results = [];
  }

  async testEndpoint(url, description) {
    console.log(`\n🔍 Testing: ${description}`);
    console.log(`🌐 URL: ${url}`);
    
    try {
      const urlObj = new URL(url);
      const options = {
        hostname: urlObj.hostname,
        port: urlObj.port || 443,
        path: urlObj.pathname,
        method: 'GET',
        timeout: 10000,
        headers: {
          'User-Agent': 'HDFC-Diagnostic/1.0'
        }
      };

      const result = await new Promise((resolve, reject) => {
        const req = https.request(options, (res) => {
          let data = '';
          res.on('data', (chunk) => data += chunk);
          res.on('end', () => {
            resolve({
              status: res.statusCode,
              headers: res.headers,
              body: data,
              success: true
            });
          });
        });

        req.on('error', (error) => {
          resolve({
            error: error.message,
            success: false
          });
        });

        req.on('timeout', () => {
          req.destroy();
          resolve({
            error: 'Request timeout (10s)',
            success: false
          });
        });

        req.end();
      });

      if (result.success) {
        console.log(`✅ Response: ${result.status}`);
        console.log(`📊 Headers: ${JSON.stringify(result.headers, null, 2).substring(0, 200)}...`);
        
        if (result.status === 404) {
          console.log(`❌ 404 Error: API endpoint not found`);
        } else if (result.status >= 500) {
          console.log(`❌ Server Error: HDFC API having issues`);
        } else if (result.status >= 400) {
          console.log(`⚠️ Client Error: Authentication or request format issues`);
        } else {
          console.log(`✅ API appears to be responding`);
        }
      } else {
        console.log(`❌ Connection Failed: ${result.error}`);
      }

      this.results.push({
        url,
        description,
        ...result
      });

      return result;

    } catch (error) {
      console.log(`❌ Test Failed: ${error.message}`);
      this.results.push({
        url,
        description,
        error: error.message,
        success: false
      });
      return { success: false, error: error.message };
    }
  }

  async runDiagnostics() {
    console.log('🛠️ HDFC API Connectivity Diagnostic');
    console.log('=====================================');
    console.log('This tool checks if HDFC APIs are responding\n');

    // Test main HDFC endpoints
    await this.testEndpoint('https://smartgatewayuat.hdfcbank.com', 'HDFC Sandbox Base URL');
    await this.testEndpoint('https://smartgatewayuat.hdfcbank.com/session', 'HDFC Sandbox Session Endpoint Base');
    await this.testEndpoint('https://smartgatewayuat.hdfcbank.com/session/session', 'HDFC Sandbox Session API');
    await this.testEndpoint('https://smartgateway.hdfcbank.com', 'HDFC Production Base URL (for comparison)');

    // Test general connectivity
    await this.testEndpoint('https://google.com', 'Internet Connectivity Test');

    this.generateReport();
  }

  generateReport() {
    console.log('\n📊 DIAGNOSTIC REPORT');
    console.log('====================');

    const successCount = this.results.filter(r => r.success).length;
    const totalTests = this.results.length;

    console.log(`Tests Run: ${totalTests}`);
    console.log(`Successful: ${successCount}`);
    console.log(`Failed: ${totalTests - successCount}`);

    console.log('\n🔍 ANALYSIS:');

    const hdfcResults = this.results.filter(r => r.url.includes('hdfcbank.com'));
    const allHdfcFailed = hdfcResults.every(r => !r.success);
    const sandboxFailed = this.results.find(r => r.url.includes('smartgatewayuat.hdfcbank.com/session/session'));

    if (allHdfcFailed) {
      console.log('❌ ALL HDFC ENDPOINTS FAILED');
      console.log('   Possible causes:');
      console.log('   1. HDFC servers are down');
      console.log('   2. Network/firewall blocking HDFC');
      console.log('   3. DNS resolution issues');
      console.log('\n💡 RECOMMENDATION: Use mock mode for now');
      console.log('   Set HDFC_ENVIRONMENT=mock in your .env.local');
    } else if (sandboxFailed && sandboxFailed.status === 404) {
      console.log('❌ HDFC SANDBOX SESSION API RETURNING 404');
      console.log('   This matches your error exactly!');
      console.log('   Possible causes:');
      console.log('   1. HDFC changed their API endpoint structure');
      console.log('   2. Your merchant account was deactivated');
      console.log('   3. API endpoint temporarily unavailable');
      console.log('\n💡 RECOMMENDATIONS:');
      console.log('   1. Contact HDFC support about API endpoint changes');
      console.log('   2. Use mock mode temporarily: HDFC_ENVIRONMENT=mock');
      console.log('   3. Check if your merchant credentials are still valid');
    } else if (sandboxFailed && sandboxFailed.status >= 500) {
      console.log('❌ HDFC SANDBOX API SERVER ERROR');
      console.log('   HDFC is having server-side issues');
      console.log('\n💡 RECOMMENDATION: Wait and retry, or use mock mode');
    } else {
      console.log('✅ HDFC APIs appear to be responding');
      console.log('   The issue might be with:');
      console.log('   1. Your specific API credentials');
      console.log('   2. Request format or headers');
      console.log('   3. Authentication tokens');
    }

    console.log('\n🚀 IMMEDIATE FIX:');
    console.log('Until HDFC issues are resolved:');
    console.log('1. Set HDFC_ENVIRONMENT=mock in .env.local');
    console.log('2. Restart your development server');
    console.log('3. Test payment functionality in mock mode');
    console.log('4. Contact HDFC support about API availability');
  }
}

// Run diagnostics
if (require.main === module) {
  const diagnostic = new HDFCDiagnostic();
  diagnostic.runDiagnostics().catch(console.error);
}

module.exports = HDFCDiagnostic; 