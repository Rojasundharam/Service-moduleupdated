import { NextRequest, NextResponse } from 'next/server';

export async function POST(request: NextRequest) {
  try {
    console.log('POST request received to /api/payment/success');
    
    // Get parameters from URL search params
    const url = new URL(request.url);
    const orderId = url.searchParams.get('order_id');
    const transactionId = url.searchParams.get('transaction_id');
    const status = url.searchParams.get('status');
    
    console.log('Extracted parameters:', { orderId, transactionId, status });
    
    // Build URL parameters
    const searchParams = new URLSearchParams();
    if (orderId) searchParams.append('order_id', orderId);
    if (transactionId) searchParams.append('transaction_id', transactionId);
    if (status) searchParams.append('status', status);
    
    // Redirect to the success page with GET method (using absolute URL)
    const baseUrl = process.env.NEXT_PUBLIC_APP_URL || 'http://localhost:3000';
    const redirectUrl = `${baseUrl}/payment/success?${searchParams.toString()}`;
    console.log('Redirecting to success page:', redirectUrl);
    
    return NextResponse.redirect(redirectUrl, 302);
  } catch (error) {
    console.error('Error handling POST to /api/payment/success:', error);
    // Fallback to success page without parameters (using absolute URL)
    const baseUrl = process.env.NEXT_PUBLIC_APP_URL || 'http://localhost:3000';
    return NextResponse.redirect(`${baseUrl}/payment/success`, 302);
  }
}

export async function GET(request: NextRequest) {
  try {
    console.log('GET request received to /api/payment/success');
    
    // Get parameters from URL search params
    const url = new URL(request.url);
    const orderId = url.searchParams.get('order_id');
    const transactionId = url.searchParams.get('transaction_id');
    const status = url.searchParams.get('status');
    
    console.log('Extracted parameters (GET):', { orderId, transactionId, status });
    
    // Build URL parameters
    const searchParams = new URLSearchParams();
    if (orderId) searchParams.append('order_id', orderId);
    if (transactionId) searchParams.append('transaction_id', transactionId);
    if (status) searchParams.append('status', status);
    
    // Redirect to the success page with GET method (using absolute URL)
    const baseUrl = process.env.NEXT_PUBLIC_APP_URL || 'http://localhost:3000';
    const redirectUrl = `${baseUrl}/payment/success?${searchParams.toString()}`;
    console.log('Redirecting to success page (GET):', redirectUrl);
    
    return NextResponse.redirect(redirectUrl, 302);
  } catch (error) {
    console.error('Error handling GET to /api/payment/success:', error);
    // Fallback to success page without parameters (using absolute URL)
    const baseUrl = process.env.NEXT_PUBLIC_APP_URL || 'http://localhost:3000';
    return NextResponse.redirect(`${baseUrl}/payment/success`, 302);
  }
} 