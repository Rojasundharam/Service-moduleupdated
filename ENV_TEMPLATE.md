# 🔧 Environment Variables Setup Template

Copy the configuration below to your `.env.local` file to fix the payment session issues.

## 🚀 Quick Start (Recommended)

Create a `.env.local` file in your project root with:

```bash
# Quick start configuration for development
HDFC_ENVIRONMENT=mock
NEXT_PUBLIC_APP_URL=http://localhost:3000

# Your Supabase configuration
NEXT_PUBLIC_SUPABASE_URL=your_supabase_project_url
NEXT_PUBLIC_SUPABASE_ANON_KEY=your_supabase_anon_key
SUPABASE_SERVICE_ROLE_KEY=your_supabase_service_role_key
```

## 📋 Complete Configuration Template

```bash
# =============================================================================
# APPLICATION CONFIGURATION
# =============================================================================

# Base URL for your application (required)
NEXT_PUBLIC_APP_URL=http://localhost:3000

# =============================================================================
# HDFC PAYMENT GATEWAY CONFIGURATION
# =============================================================================

# HDFC Environment: mock | sandbox | production
HDFC_ENVIRONMENT=mock

# HDFC API Credentials (required for sandbox/production)
HDFC_API_KEY=your_hdfc_api_key_here
HDFC_MERCHANT_ID=your_merchant_id_here  
HDFC_PAYMENT_PAGE_CLIENT_ID=your_client_id_here
HDFC_RESPONSE_KEY=your_response_key_here

# =============================================================================
# SUPABASE DATABASE CONFIGURATION  
# =============================================================================

# Supabase Project URL (required)
NEXT_PUBLIC_SUPABASE_URL=your_supabase_project_url

# Supabase Anon Key (required)
NEXT_PUBLIC_SUPABASE_ANON_KEY=your_supabase_anon_key

# Supabase Service Role Key (required for server-side operations)
SUPABASE_SERVICE_ROLE_KEY=your_supabase_service_role_key
```

## 🎯 Configuration Options

### **Development Mode (Mock Payments)**
```bash
HDFC_ENVIRONMENT=mock
NEXT_PUBLIC_APP_URL=http://localhost:3000
```
- ✅ No HDFC credentials needed
- ✅ Payments work in mock mode
- ✅ Perfect for development and testing

### **Sandbox Mode (HDFC Testing)**
```bash
HDFC_ENVIRONMENT=sandbox
HDFC_API_KEY=your_sandbox_key
HDFC_MERCHANT_ID=your_sandbox_merchant
HDFC_RESPONSE_KEY=your_sandbox_response_key
NEXT_PUBLIC_APP_URL=http://localhost:3000
```

### **Production Mode (Live Payments)**
```bash
HDFC_ENVIRONMENT=production
HDFC_API_KEY=your_production_key
HDFC_MERCHANT_ID=your_production_merchant  
HDFC_RESPONSE_KEY=your_production_response_key
NEXT_PUBLIC_APP_URL=https://yourdomain.com
```

## ⚡ After Setup

1. **Save the `.env.local` file**
2. **Restart your development server:**
   ```bash
   npm run dev
   ```
3. **Test payment creation:**
   - Go to `/student` page
   - Select a service
   - Click "Pay Now" 
   - Should work without errors

## 🔒 Security Notes

- 🚨 Never commit `.env.local` to version control
- 🔐 Keep production credentials secure  
- 🧪 Use mock mode for development
- 🔍 Different credentials for sandbox vs production

## 💡 Tips

- Use **mock mode** first to ensure everything works
- Switch to **sandbox mode** when ready to test with HDFC
- Only use **production mode** for live payments
- Restart server after changing environment variables 