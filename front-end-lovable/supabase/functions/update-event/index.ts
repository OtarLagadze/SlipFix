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

function validateString(value: unknown, maxLength: number): string | undefined {
  if (value === undefined) return undefined;
  if (value === null) return undefined;
  if (typeof value !== 'string') return undefined;
  return value.trim().slice(0, maxLength);
}

function validateDateTime(value: unknown): string | undefined {
  if (value === undefined) return undefined;
  if (typeof value !== 'string') return undefined;
  const date = new Date(value);
  if (isNaN(date.getTime())) return undefined;
  return date.toISOString();
}

function validateUUID(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  const uuidRegex = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
  return uuidRegex.test(value) ? value : null;
}

function generateErrorId(): string {
  return `ERR_${Date.now().toString(36).toUpperCase()}`;
}

async function refreshGoogleToken(supabase: any, userId: string, refreshToken: string): Promise<string | null> {
  const clientId = Deno.env.get('GOOGLE_CLIENT_ID');
  const clientSecret = Deno.env.get('GOOGLE_CLIENT_SECRET');

  const response = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      client_id: clientId,
      client_secret: clientSecret,
      refresh_token: refreshToken,
      grant_type: 'refresh_token',
    }),
  });

  const data = await response.json();
  if (!response.ok) {
    const errorId = generateErrorId();
    console.error(`[${errorId}] Token refresh failed`);
    return null;
  }

  const expiresAt = new Date(Date.now() + data.expires_in * 1000).toISOString();
  await supabase
    .from('users')
    .update({
      google_access_token: data.access_token,
      google_token_expiry: expiresAt,
    })
    .eq('id', userId);

  return data.access_token;
}

async function getValidAccessToken(supabase: any, user: any): Promise<string | null> {
  const now = new Date();
  const expiry = new Date(user.google_token_expiry);
  
  if (expiry.getTime() - now.getTime() < 5 * 60 * 1000) {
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
    
    // Validate event ID
    const eventId = validateUUID(body.eventId);
    if (!eventId) {
      return new Response(
        JSON.stringify({ error: 'Valid event ID is required' }),
        { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    // Validate optional fields
    const title = validateString(body.title, MAX_TITLE_LENGTH);
    const description = validateString(body.description, MAX_DESCRIPTION_LENGTH);
    const location = validateString(body.location, MAX_LOCATION_LENGTH);
    const start_time = validateDateTime(body.start_time);
    const end_time = validateDateTime(body.end_time);
    const event_type = validateString(body.event_type, 50);
    const color = validateString(body.color, 20);

    // Validate time range if both provided
    if (start_time && end_time && new Date(start_time) >= new Date(end_time)) {
      return new Response(
        JSON.stringify({ error: 'Start time must be before end time' }),
        { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    // Get the event to check ownership and if it's a Google event
    const { data: event, error: eventError } = await supabase
      .from('events')
      .select('*')
      .eq('id', eventId)
      .eq('user_id', session.user_id)
      .single();

    if (eventError || !event) {
      return new Response(
        JSON.stringify({ error: 'Event not found' }),
        { status: 404, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    // Build update data (only include defined fields)
    const updateData: Record<string, any> = {};
    if (title !== undefined) updateData.title = title;
    if (description !== undefined) updateData.description = description;
    if (start_time !== undefined) updateData.start_time = start_time;
    if (end_time !== undefined) updateData.end_time = end_time;
    if (location !== undefined) updateData.location = location;
    if (event_type !== undefined) updateData.event_type = event_type;
    if (color !== undefined) updateData.color = color;

    if (Object.keys(updateData).length === 0) {
      return new Response(
        JSON.stringify({ error: 'No valid fields to update' }),
        { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    // Update local database
    const { error: updateError } = await supabase
      .from('events')
      .update(updateData)
      .eq('id', eventId);

    if (updateError) {
      const errorId = generateErrorId();
      console.error(`[${errorId}] Database update error:`, updateError);
      return new Response(
        JSON.stringify({ error: 'Failed to update event' }),
        { status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    // If it's a Google event, push changes to Google Calendar
    if (event.google_event_id) {
      const { data: user } = await supabase
        .from('users')
        .select('*')
        .eq('id', session.user_id)
        .single();

      if (user?.google_calendar_connected && user?.google_refresh_token) {
        const accessToken = await getValidAccessToken(supabase, user);
        
        if (accessToken) {
          const googleEventData: Record<string, any> = {};
          if (title !== undefined) googleEventData.summary = title;
          if (description !== undefined) googleEventData.description = description;
          if (location !== undefined) googleEventData.location = location;
          if (start_time !== undefined) {
            googleEventData.start = { dateTime: start_time, timeZone: 'UTC' };
          }
          if (end_time !== undefined) {
            googleEventData.end = { dateTime: end_time, timeZone: 'UTC' };
          }

          const googleResponse = await fetch(
            `https://www.googleapis.com/calendar/v3/calendars/primary/events/${event.google_event_id}`,
            {
              method: 'PATCH',
              headers: {
                'Authorization': `Bearer ${accessToken}`,
                'Content-Type': 'application/json',
              },
              body: JSON.stringify(googleEventData),
            }
          );

          if (!googleResponse.ok) {
            const errorId = generateErrorId();
            console.error(`[${errorId}] Google Calendar update failed`);
            // Don't fail the whole request, local update succeeded
          }
        }
      }
    }

    return new Response(
      JSON.stringify({ success: true, message: 'Event updated' }),
      { status: 200, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
    );
  } catch (error) {
    const errorId = generateErrorId();
    console.error(`[${errorId}] Update event error:`, error);
    return new Response(
      JSON.stringify({ error: 'An unexpected error occurred' }),
      { status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
    );
  }
});
