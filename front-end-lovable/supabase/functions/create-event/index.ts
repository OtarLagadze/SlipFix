import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type, x-session-token',
};

// Input validation helpers
const MAX_TITLE_LENGTH = 255;
const MAX_DESCRIPTION_LENGTH = 10000;
const MAX_LOCATION_LENGTH = 500;

function validateString(value: unknown, maxLength: number): string | null {
  if (value === undefined || value === null) return null;
  if (typeof value !== 'string') return null;
  return value.trim().slice(0, maxLength);
}

function validateRequiredString(value: unknown, maxLength: number): string | null {
  if (typeof value !== 'string' || !value.trim()) return null;
  return value.trim().slice(0, maxLength);
}

function validateDateTime(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  const date = new Date(value);
  if (isNaN(date.getTime())) return null;
  return date.toISOString();
}

function generateErrorId(): string {
  return `ERR_${Date.now().toString(36).toUpperCase()}`;
}

// Refresh Google access token
async function refreshGoogleToken(supabase: any, userId: string, refreshToken: string): Promise<string | null> {
  try {
    const response = await fetch('https://oauth2.googleapis.com/token', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        client_id: Deno.env.get('GOOGLE_CLIENT_ID') ?? '',
        client_secret: Deno.env.get('GOOGLE_CLIENT_SECRET') ?? '',
        refresh_token: refreshToken,
        grant_type: 'refresh_token',
      }),
    });

    const data = await response.json();
    if (data.access_token) {
      const expiryTime = new Date(Date.now() + (data.expires_in * 1000));
      await supabase
        .from('users')
        .update({
          google_access_token: data.access_token,
          google_token_expiry: expiryTime.toISOString(),
        })
        .eq('id', userId);
      return data.access_token;
    }
    return null;
  } catch (error) {
    const errorId = generateErrorId();
    console.error(`[${errorId}] Token refresh error:`, error);
    return null;
  }
}

// Get valid access token (refresh if needed)
async function getValidAccessToken(supabase: any, user: any): Promise<string | null> {
  const tokenExpiry = user.google_token_expiry ? new Date(user.google_token_expiry) : null;
  const isExpired = !tokenExpiry || tokenExpiry < new Date();
  
  if (isExpired && user.google_refresh_token) {
    return await refreshGoogleToken(supabase, user.id, user.google_refresh_token);
  }
  return user.google_access_token;
}

serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response(null, { headers: corsHeaders });
  }

  try {
    const sessionToken = req.headers.get('x-session-token');
    if (!sessionToken) {
      return new Response(
        JSON.stringify({ error: 'Authentication required' }),
        { status: 401, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    const supabase = createClient(
      Deno.env.get('SUPABASE_URL') ?? '',
      Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? ''
    );

    // Validate session
    const { data: session, error: sessionError } = await supabase
      .from('sessions')
      .select('user_id, expires_at')
      .eq('session_token', sessionToken)
      .single();

    if (sessionError || !session) {
      return new Response(
        JSON.stringify({ error: 'Invalid session' }),
        { status: 401, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    if (new Date(session.expires_at) < new Date()) {
      return new Response(
        JSON.stringify({ error: 'Session expired' }),
        { status: 401, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    const body = await req.json();
    
    // Validate inputs
    const title = validateRequiredString(body.title, MAX_TITLE_LENGTH);
    const description = validateString(body.description, MAX_DESCRIPTION_LENGTH);
    const location = validateString(body.location, MAX_LOCATION_LENGTH);
    const start_time = validateDateTime(body.start_time);
    const end_time = validateDateTime(body.end_time);
    const event_type = validateString(body.event_type, 50) || 'default';
    const color = validateString(body.color, 20);
    const create_on_google = body.create_on_google === true;

    if (!title) {
      return new Response(
        JSON.stringify({ error: 'Title is required and must be a valid string' }),
        { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    if (!start_time || !end_time) {
      return new Response(
        JSON.stringify({ error: 'Valid start and end times are required' }),
        { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    if (new Date(start_time) >= new Date(end_time)) {
      return new Response(
        JSON.stringify({ error: 'Start time must be before end time' }),
        { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    let googleEventId = null;

    // If creating on Google Calendar, do that first
    if (create_on_google) {
      const { data: user, error: userError } = await supabase
        .from('users')
        .select('*')
        .eq('id', session.user_id)
        .single();

      if (userError || !user) {
        return new Response(
          JSON.stringify({ error: 'User not found' }),
          { status: 404, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
        );
      }

      if (!user.google_calendar_connected) {
        return new Response(
          JSON.stringify({ error: 'Google Calendar not connected' }),
          { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
        );
      }

      const accessToken = await getValidAccessToken(supabase, user);
      if (!accessToken) {
        return new Response(
          JSON.stringify({ error: 'Unable to access Google Calendar. Please reconnect.' }),
          { status: 401, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
        );
      }

      const googleEvent = {
        summary: title,
        description: description || undefined,
        location: location || undefined,
        start: { dateTime: start_time, timeZone: 'UTC' },
        end: { dateTime: end_time, timeZone: 'UTC' },
      };

      const googleResponse = await fetch(
        'https://www.googleapis.com/calendar/v3/calendars/primary/events',
        {
          method: 'POST',
          headers: {
            'Authorization': `Bearer ${accessToken}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify(googleEvent),
        }
      );

      if (!googleResponse.ok) {
        const errorId = generateErrorId();
        const errorData = await googleResponse.json();
        console.error(`[${errorId}] Google Calendar API error:`, errorData);
        return new Response(
          JSON.stringify({ error: 'Failed to create event on Google Calendar' }),
          { status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
        );
      }

      const googleData = await googleResponse.json();
      googleEventId = googleData.id;
    }

    // Create event in database
    const eventData = {
      user_id: session.user_id,
      title,
      description,
      start_time,
      end_time,
      location,
      event_type,
      color,
      google_event_id: googleEventId,
    };

    const { data: newEvent, error: insertError } = await supabase
      .from('events')
      .insert(eventData)
      .select()
      .single();

    if (insertError) {
      const errorId = generateErrorId();
      console.error(`[${errorId}] Database insert error:`, insertError);
      return new Response(
        JSON.stringify({ error: 'Failed to create event' }),
        { status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    return new Response(
      JSON.stringify({ success: true, event: newEvent }),
      { status: 200, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
    );
  } catch (error) {
    const errorId = generateErrorId();
    console.error(`[${errorId}] Create event error:`, error);
    return new Response(
      JSON.stringify({ error: 'An unexpected error occurred' }),
      { status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
    );
  }
});
