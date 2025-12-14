const SUPABASE_URL = import.meta.env.VITE_SUPABASE_URL;
const SESSION_KEY = 'slipfix_session_token';

export interface User {
  id: string;
  email: string;
  google_calendar_connected?: boolean;
}

export interface AuthResponse {
  session_token: string;
  user: User;
  expires_at: string;
}

export interface SessionValidation {
  valid: boolean;
  user?: User;
  expires_at?: string;
  error?: string;
}

// Get stored session token
export function getSessionToken(): string | null {
  return localStorage.getItem(SESSION_KEY);
}

// Store session token
export function setSessionToken(token: string): void {
  localStorage.setItem(SESSION_KEY, token);
}

// Clear session token
export function clearSessionToken(): void {
  localStorage.removeItem(SESSION_KEY);
}

// Signup
export async function signup(email: string, password: string): Promise<AuthResponse> {
  const response = await fetch(`${SUPABASE_URL}/functions/v1/signup`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ email, password }),
  });

  const data = await response.json();

  if (!response.ok) {
    throw new Error(data.error || 'Signup failed');
  }

  setSessionToken(data.session_token);
  return data;
}

// Login
export async function login(email: string, password: string): Promise<AuthResponse> {
  const response = await fetch(`${SUPABASE_URL}/functions/v1/login`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ email, password }),
  });

  const data = await response.json();

  if (!response.ok) {
    throw new Error(data.error || 'Login failed');
  }

  setSessionToken(data.session_token);
  return data;
}

// Logout
export async function logout(): Promise<void> {
  const sessionToken = getSessionToken();
  
  if (sessionToken) {
    try {
      await fetch(`${SUPABASE_URL}/functions/v1/logout`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-session-token': sessionToken,
        },
      });
    } catch (error) {
      console.error('Logout error:', error);
    }
  }

  clearSessionToken();
}

// Validate session
export async function validateSession(): Promise<SessionValidation> {
  const sessionToken = getSessionToken();

  if (!sessionToken) {
    return { valid: false, error: 'No session token' };
  }

  try {
    const response = await fetch(`${SUPABASE_URL}/functions/v1/validate-session`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-session-token': sessionToken,
      },
    });

    const data = await response.json();

    if (!response.ok || !data.valid) {
      clearSessionToken();
      return { valid: false, error: data.error };
    }

    return data;
  } catch (error) {
    console.error('Session validation error:', error);
    return { valid: false, error: 'Network error' };
  }
}
