const SUPABASE_URL = import.meta.env.VITE_SUPABASE_URL;

export interface GoogleAuthUrlResponse {
  url: string;
}

export interface GoogleSyncResponse {
  success: boolean;
  synced: number;
  created: number;
  updated: number;
  message: string;
}

export interface CalendarEvent {
  id: string;
  user_id: string;
  google_event_id: string | null;
  title: string;
  description: string | null;
  start_time: string;
  end_time: string;
  location: string | null;
  event_type: string;
  color: string | null;
  created_at: string;
  updated_at: string;
}

// Get session token from localStorage
function getSessionToken(): string | null {
  return localStorage.getItem('slipfix_session_token');
}

// Get Google OAuth URL
export async function getGoogleAuthUrl(): Promise<string> {
  const response = await fetch(`${SUPABASE_URL}/functions/v1/google-auth-url`, {
    method: 'GET',
    headers: {
      'Content-Type': 'application/json',
    },
  });

  const data = await response.json();

  if (!response.ok) {
    throw new Error(data.error || 'Failed to get auth URL');
  }

  return data.url;
}

// Exchange Google OAuth code for tokens
export async function exchangeGoogleCode(code: string): Promise<void> {
  const sessionToken = getSessionToken();
  if (!sessionToken) {
    throw new Error('Not authenticated');
  }

  const response = await fetch(`${SUPABASE_URL}/functions/v1/google-callback`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'x-session-token': sessionToken,
    },
    body: JSON.stringify({ code }),
  });

  const data = await response.json();

  if (!response.ok) {
    throw new Error(data.error || 'Failed to connect Google Calendar');
  }
}

// Sync Google Calendar events
export async function syncGoogleCalendar(): Promise<GoogleSyncResponse> {
  const sessionToken = getSessionToken();
  if (!sessionToken) {
    throw new Error('Not authenticated');
  }

  const response = await fetch(`${SUPABASE_URL}/functions/v1/google-sync`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'x-session-token': sessionToken,
    },
  });

  const data = await response.json();

  if (!response.ok) {
    throw new Error(data.error || 'Failed to sync calendar');
  }

  return data;
}

// Get events from database
export async function getEvents(start?: string, end?: string): Promise<CalendarEvent[]> {
  const sessionToken = getSessionToken();
  if (!sessionToken) {
    throw new Error('Not authenticated');
  }

  const params = new URLSearchParams();
  if (start) params.set('start', start);
  if (end) params.set('end', end);

  const response = await fetch(`${SUPABASE_URL}/functions/v1/get-events?${params.toString()}`, {
    method: 'GET',
    headers: {
      'Content-Type': 'application/json',
      'x-session-token': sessionToken,
    },
  });

  const data = await response.json();

  if (!response.ok) {
    throw new Error(data.error || 'Failed to fetch events');
  }

  return data.events;
}

// Create a new event
export async function createEvent(eventData: {
  title: string;
  description?: string;
  start_time: string;
  end_time: string;
  location?: string;
  event_type?: string;
  color?: string;
  create_on_google?: boolean;
}): Promise<CalendarEvent> {
  const sessionToken = getSessionToken();
  if (!sessionToken) {
    throw new Error('Not authenticated');
  }

  const response = await fetch(`${SUPABASE_URL}/functions/v1/create-event`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'x-session-token': sessionToken,
    },
    body: JSON.stringify(eventData),
  });

  const data = await response.json();

  if (!response.ok) {
    throw new Error(data.error || 'Failed to create event');
  }

  return data.event;
}

// Update an event (also syncs to Google if it's a Google event)
export async function updateEvent(eventId: string, eventData: {
  title?: string;
  description?: string;
  start_time?: string;
  end_time?: string;
  location?: string;
  event_type?: string;
  color?: string;
}): Promise<void> {
  const sessionToken = getSessionToken();
  if (!sessionToken) {
    throw new Error('Not authenticated');
  }

  const response = await fetch(`${SUPABASE_URL}/functions/v1/update-event`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'x-session-token': sessionToken,
    },
    body: JSON.stringify({ eventId, ...eventData }),
  });

  const data = await response.json();

  if (!response.ok) {
    throw new Error(data.error || 'Failed to update event');
  }
}

// Delete an event (also deletes from Google if it's a Google event)
export async function deleteEventApi(eventId: string): Promise<void> {
  const sessionToken = getSessionToken();
  if (!sessionToken) {
    throw new Error('Not authenticated');
  }

  const response = await fetch(`${SUPABASE_URL}/functions/v1/delete-event`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'x-session-token': sessionToken,
    },
    body: JSON.stringify({ eventId }),
  });

  const data = await response.json();

  if (!response.ok) {
    throw new Error(data.error || 'Failed to delete event');
  }
}
