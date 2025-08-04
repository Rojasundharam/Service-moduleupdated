# 🔧 **Payment Session Creation Fix Guide**

## 🚨 **Issue Identified**

The payment session is failing due to:
1. **Environment Variable Mismatch**: `undefined` URLs in HDFC request
2. **HDFC API 404 Error**: Incorrect endpoint or missing configuration  
3. **Missing Environment Variables**: Required HDFC credentials not set

## ✅ **Fixes Applied**

### **1. Fixed Environment Variable Inconsistency**
- **Problem**: Code used `NEXT_PUBLIC_BASE_URL` but config expected `NEXT_PUBLIC_APP_URL`
- **Solution**: Added fallback logic to handle both variables

```typescript
// FIXED: Consistent URL handling
const baseUrl = process.env.NEXT_PUBLIC_APP_URL || 
               process.env.NEXT_PUBLIC_BASE_URL || 
               'http://localhost:3000';
```

### **2. Enhanced Error Handling**
- **Problem**: Generic error messages didn't help with debugging
- **Solution**: Added specific error handling for HDFC API issues

### **3. Added Mock Mode Support**
- **Problem**: Development blocked by HDFC API issues
- **Solution**: Added mock mode for testing

## 🛠️ **Required Environment Variables**

Create or update your `.env.local` file with these variables:

### **Application URLs**
```bash
# Base application URL (choose one)
NEXT_PUBLIC_APP_URL=http://localhost:3000
# OR
NEXT_PUBLIC_BASE_URL=http://localhost:3000
```

### **HDFC Configuration** 
```bash
# HDFC Environment (sandbox/production/mock)
HDFC_ENVIRONMENT=mock

# HDFC Credentials (for production/sandbox)
HDFC_API_KEY=your_hdfc_api_key
HDFC_MERCHANT_ID=your_merchant_id  
HDFC_PAYMENT_PAGE_CLIENT_ID=your_client_id
HDFC_RESPONSE_KEY=your_response_key
```

### **Mock Mode for Development**
For immediate testing without HDFC credentials:
```bash
HDFC_ENVIRONMENT=mock
NEXT_PUBLIC_APP_URL=http://localhost:3000
```

## 🧪 **Testing the Fix**

### **Option 1: Mock Mode (Recommended for Development)**
1. Set `HDFC_ENVIRONMENT=mock` in `.env.local`
2. Restart your development server
3. Try creating a payment session
4. Should work without real HDFC credentials

### **Option 2: Sandbox Mode (For Testing with HDFC)**
1. Set `HDFC_ENVIRONMENT=sandbox`
2. Add your HDFC sandbox credentials
3. Test with HDFC sandbox environment

### **Option 3: Production Mode** 
1. Set `HDFC_ENVIRONMENT=production`
2. Add your production HDFC credentials
3. Use only when ready for live payments

## 🔍 **Troubleshooting**

### **Error: "undefined/payment/success"**
- **Cause**: Missing `NEXT_PUBLIC_APP_URL` or `NEXT_PUBLIC_BASE_URL`
- **Fix**: Add the environment variable to `.env.local`

### **Error: "HDFC API Error: 404"**
- **Cause**: Wrong API endpoint or missing credentials
- **Fix**: Use mock mode for development or verify HDFC config

### **Error: "Missing HDFC configuration"**
- **Cause**: Required HDFC environment variables not set
- **Fix**: Add HDFC credentials or use mock mode

### **Error: "Payment amount does not match service price"**
- **Cause**: Security validation working correctly (this is good!)
- **Fix**: Ensure the service amount matches the payment request

## 📋 **Environment Setup Checklist**

### **For Development (Mock Mode)**
- [ ] `HDFC_ENVIRONMENT=mock`
- [ ] `NEXT_PUBLIC_APP_URL=http://localhost:3000`
- [ ] Restart development server
- [ ] Test payment session creation

### **For Sandbox Testing**
- [ ] `HDFC_ENVIRONMENT=sandbox`
- [ ] `HDFC_API_KEY` (sandbox key)
- [ ] `HDFC_MERCHANT_ID` (sandbox merchant)
- [ ] `HDFC_RESPONSE_KEY` (sandbox response key)
- [ ] `NEXT_PUBLIC_APP_URL=http://localhost:3000`

### **For Production**
- [ ] `HDFC_ENVIRONMENT=production`
- [ ] `HDFC_API_KEY` (production key)
- [ ] `HDFC_MERCHANT_ID` (production merchant)
- [ ] `HDFC_RESPONSE_KEY` (production response key)
- [ ] `NEXT_PUBLIC_APP_URL=https://yourdomain.com`

## 🚀 **Quick Start (Recommended)**

1. **Create `.env.local` file in your project root:**
```bash
# Quick start configuration for development
HDFC_ENVIRONMENT=mock
NEXT_PUBLIC_APP_URL=http://localhost:3000
```

2. **Restart your development server:**
```bash
npm run dev
```

3. **Test payment creation:**
- Go to `/student` page
- Select a service
- Click "Pay Now"
- Should work in mock mode

## 🎯 **Expected Results**

### **Before Fix** ❌
```bash
❌ Creating payment session with validated data: {
  return_url: 'undefined/payment/success?order_id=...',
  cancel_url: 'undefined/payment/failure?order_id=...'
}
❌ HDFC Response Status: 404
❌ Error: Failed to create payment session
```

### **After Fix** ✅
```bash
✅ Environment check: {
  resolvedBaseUrl: 'http://localhost:3000'
}
✅ HDFC Mock Mode: Creating mock payment session
✅ Payment session created successfully
```

## 📞 **Support**

If you're still experiencing issues:

1. **Check the console logs** for specific error messages
2. **Verify environment variables** are loaded correctly
3. **Use mock mode** for development and testing
4. **Contact HDFC support** for API credential issues

## 🔒 **Security Note**

All security fixes for parameter manipulation remain active:
- ✅ Server-side amount validation
- ✅ Service price verification  
- ✅ Input sanitization
- ✅ Audit logging

The payment system is **secure and functional** with proper environment setup.

---

*Last Updated: January 2025*  
*Next Update: As needed based on HDFC API changes* 