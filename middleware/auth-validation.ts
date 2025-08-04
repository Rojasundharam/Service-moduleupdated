import { NextRequest, NextResponse } from 'next/server';
import { createClient } from '@supabase/supabase-js';
import jwt from 'jsonwebtoken';

export async function validateAuthenticatedUser(request: NextRequest) {
  try {
    // Get auth token from headers
    const authHeader = request.headers.get('authorization');
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      return {
        isValid: false,
        error: 'Authentication required',
        userId: null
      };
    }

    const token = authHeader.substring(7);
    
    // Verify JWT token
    try {
      const decoded = jwt.verify(token, process.env.JWT_SECRET || 'your-secret-key') as any;
      
      if (!decoded.sub) {
        return {
          isValid: false,
          error: 'Invalid token',
          userId: null
        };
      }

      // Verify user exists in database
      const supabase = createClient(
        process.env.NEXT_PUBLIC_SUPABASE_URL!,
        process.env.SUPABASE_SERVICE_ROLE_KEY!
      );

      const { data: user, error } = await supabase
        .from('profiles')
        .select('id, email, full_name, phone')
        .eq('id', decoded.sub)
        .single();

      if (error || !user) {
        return {
          isValid: false,
          error: 'User not found',
          userId: null
        };
      }

      return {
        isValid: true,
        error: null,
        userId: user.id,
        userEmail: user.email,
        userName: user.full_name,
        userPhone: user.phone
      };

    } catch (error) {
      return {
        isValid: false,
        error: 'Invalid or expired token',
        userId: null
      };
    }

  } catch (error) {
    return {
      isValid: false,
      error: 'Authentication error',
      userId: null
    };
  }
}

export function enforceCustomerDataIntegrity(
  providedData: {
    email?: string;
    name?: string;
    phone?: string;
  },
  authenticatedData: {
    email?: string;
    name?: string;
    phone?: string;
  }
): { isValid: boolean; errors: string[] } {
  const errors: string[] = [];

  // Email must match exactly
  if (providedData.email && authenticatedData.email) {
    if (providedData.email.toLowerCase() !== authenticatedData.email.toLowerCase()) {
      errors.push('Email does not match authenticated user');
    }
  }

  // Phone must match (normalize for comparison)
  if (providedData.phone && authenticatedData.phone) {
    const normalizedProvided = providedData.phone.replace(/[\s\-\+]/g, '');
    const normalizedAuth = authenticatedData.phone.replace(/[\s\-\+]/g, '');
    
    if (!normalizedProvided.endsWith(normalizedAuth) && 
        !normalizedAuth.endsWith(normalizedProvided)) {
      errors.push('Phone number does not match authenticated user');
    }
  }

  // Name can have variations, so we'll be more lenient
  if (providedData.name && authenticatedData.name) {
    const providedNameLower = providedData.name.toLowerCase();
    const authNameLower = authenticatedData.name.toLowerCase();
    
    // Check if the provided name contains the authenticated name or vice versa
    if (!providedNameLower.includes(authNameLower) && 
        !authNameLower.includes(providedNameLower)) {
      // Only warn, don't error - names can have legitimate variations
      console.warn('Name variation detected:', {
        provided: providedData.name,
        authenticated: authenticatedData.name
      });
    }
  }

  return {
    isValid: errors.length === 0,
    errors
  };
}