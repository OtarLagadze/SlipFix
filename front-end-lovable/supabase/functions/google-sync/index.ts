import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type, x-session-token',
};

async function refreshGoogleToken(supabase: any, userId: string, refreshToken: string): Promise<string | null> {
  const clientId = Deno.env.get('GOOGLE_CLIENT_ID');
  const clientSecret = Deno.env.get('GOOGLE_CLIENT_SECRET');

  console.log('Refreshing Google token for user:', userId);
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
    console.error('Token refresh failed:', data);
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

  console.log('Token refreshed successfully');
  return data.access_token;
}

async function getValidAccessToken(supabase: any, user: any): Promise<string | null> {
  const now = new Date();
  const expiry = new Date(user.google_token_expiry);
  
  // Refresh if token expires in less than 5 minutes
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
        JSON.stringify({ error: 'No session token provided' }),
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

    // Get user with Google tokens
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

    if (!user.google_calendar_connected || !user.google_refresh_token) {
      return new Response(
        JSON.stringify({ error: 'Google Calendar not connected' }),
        { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    // Get valid access token (refresh if needed)
    const accessToken = await getValidAccessToken(supabase, user);
    if (!accessToken) {
      return new Response(
        JSON.stringify({ error: 'Failed to get valid access token' }),
        { status: 401, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    // Fetch events from Google Calendar
    const now = new Date().toISOString();
    const timeMax = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString(); // 30 days ahead
    
    console.log('Fetching Google Calendar events...');
    const calendarResponse = await fetch(
      `https://www.googleapis.com/calendar/v3/calendars/primary/events?timeMin=${now}&timeMax=${timeMax}&singleEvents=true&orderBy=startTime`,
      {
        headers: {
          Authorization: `Bearer ${accessToken}`,
        },
      }
    );

    if (!calendarResponse.ok) {
      const errorData = await calendarResponse.json();
      console.error('Calendar fetch failed:', errorData);
      return new Response(
        JSON.stringify({ error: 'Failed to fetch calendar events' }),
        { status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    const calendarData = await calendarResponse.json();
    const googleEvents = calendarData.items || [];
    console.log(`Fetched ${googleEvents.length} events from Google Calendar`);

    // Sync events to database
    let synced = 0;
    let created = 0;
    let updated = 0;

    for (const gEvent of googleEvents) {
      if (!gEvent.start || !gEvent.end) continue;

      const startTime = gEvent.start.dateTime || gEvent.start.date;
      const endTime = gEvent.end.dateTime || gEvent.end.date;

      const eventData = {
        user_id: session.user_id,
        google_event_id: gEvent.id,
        title: gEvent.summary || 'Untitled Event',
        description: gEvent.description || null,
        start_time: startTime,
        end_time: endTime,
        location: gEvent.location || null,
        event_type: 'google',
      };

      // Check if event exists
      const { data: existing } = await supabase
        .from('events')
        .select('id, updated_at')
        .eq('user_id', session.user_id)
        .eq('google_event_id', gEvent.id)
        .single();

      if (existing) {
        // Update existing event
        const { error } = await supabase
          .from('events')
          .update(eventData)
          .eq('id', existing.id);
        
        if (!error) updated++;
      } else {
        // Create new event
        const { error } = await supabase
          .from('events')
          .insert(eventData);
        
        if (!error) created++;
      }
      synced++;
    }

    // Update last sync time
    await supabase
      .from('users')
      .update({ last_calendar_sync: new Date().toISOString() })
      .eq('id', session.user_id);

    console.log(`Sync complete: ${created} created, ${updated} updated`);
    return new Response(
      JSON.stringify({ 
        success: true, 
        synced,
        created,
        updated,
        message: `Synced ${synced} events (${created} new, ${updated} updated)` 
      }),
      { status: 200, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
    );
  } catch (error) {
    console.error('Sync error:', error);
    return new Response(
      JSON.stringify({ error: 'Internal server error' }),
      { status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
    );
  }
});
