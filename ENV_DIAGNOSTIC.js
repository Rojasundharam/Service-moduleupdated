/**
 * Environment Variable Diagnostic
 * This will check what's actually being loaded
 */

console.log('🔍 ENVIRONMENT DIAGNOSTIC');
console.log('========================');
console.log('');

console.log('📋 Current Environment Variables:');
console.log('HDFC_ENVIRONMENT:', process.env.HDFC_ENVIRONMENT || 'UNDEFINED');
console.log('HDFC_MERCHANT_ID:', process.env.HDFC_MERCHANT_ID ? '[SET]' : 'UNDEFINED');
console.log('HDFC_API_KEY:', process.env.HDFC_API_KEY ? '[SET]' : 'UNDEFINED');
console.log('NEXT_PUBLIC_APP_URL:', process.env.NEXT_PUBLIC_APP_URL || 'UNDEFINED');
console.log('NEXT_PUBLIC_BASE_URL:', process.env.NEXT_PUBLIC_BASE_URL || 'UNDEFINED');
console.log('');

console.log('🔄 Expected Values for Mock Mode:');
console.log('HDFC_ENVIRONMENT should be: mock');
console.log('Current value is:', process.env.HDFC_ENVIRONMENT || 'UNDEFINED');
console.log('');

if (process.env.HDFC_ENVIRONMENT !== 'mock') {
  console.log('❌ PROBLEM IDENTIFIED!');
  console.log('HDFC_ENVIRONMENT is not set to "mock"');
  console.log('');
  console.log('✅ FIXES:');
  console.log('1. Check your .env.local file');
  console.log('2. Make sure it contains: HDFC_ENVIRONMENT=mock');
  console.log('3. Restart your development server');
  console.log('4. Make sure there are no spaces around the = sign');
  console.log('');
} else {
  console.log('✅ Environment variable is correct!');
  console.log('The issue might be elsewhere...');
  console.log('');
}

// Check if .env.local exists
const fs = require('fs');
const path = require('path');

const envPath = path.join(process.cwd(), '.env.local');
console.log('📁 Checking .env.local file:');
console.log('Path:', envPath);

try {
  if (fs.existsSync(envPath)) {
    const envContent = fs.readFileSync(envPath, 'utf8');
    console.log('✅ File exists');
    console.log('');
    console.log('📄 Current .env.local content:');
    console.log('----------------------------');
    console.log(envContent);
    console.log('----------------------------');
    console.log('');
    
    if (envContent.includes('HDFC_ENVIRONMENT=mock')) {
      console.log('✅ HDFC_ENVIRONMENT=mock found in file');
    } else if (envContent.includes('HDFC_ENVIRONMENT=sandbox')) {
      console.log('❌ Found HDFC_ENVIRONMENT=sandbox - needs to be changed to mock');
    } else if (envContent.includes('HDFC_ENVIRONMENT=')) {
      console.log('⚠️ Found HDFC_ENVIRONMENT but not set to mock');
    } else {
      console.log('❌ HDFC_ENVIRONMENT not found in .env.local');
    }
    
  } else {
    console.log('❌ .env.local file does not exist');
  }
} catch (error) {
  console.log('❌ Error reading .env.local:', error.message);
}

console.log('');
console.log('🚀 QUICK FIX COMMANDS:');
console.log('======================');
console.log('Run these commands to fix:');
console.log('');
console.log('# For Windows PowerShell:');
console.log('echo "HDFC_ENVIRONMENT=mock" > .env.local');
console.log('echo "NEXT_PUBLIC_APP_URL=http://localhost:3000" >> .env.local');
console.log('');
console.log('# Then restart your dev server:');
console.log('# Ctrl+C and then: npm run dev');
console.log(''); 