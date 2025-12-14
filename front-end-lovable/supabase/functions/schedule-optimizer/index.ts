import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type, x-session-token",
};

const SCHEDULER_API_URL = "https://slipfix-backend.fly.dev/schedule";

function generateErrorId(): string {
  return `ERR_${Date.now().toString(36).toUpperCase()}`;
}

// Parse time input to minutes (accepts both minutes number and HH:MM string)
function parseTimeToMinutes(value: unknown): number | null {
  // Handle numeric minutes (e.g., 480 for 8:00)
  if (typeof value === 'number' && value >= 0 && value <= 1440) {
    return Math.floor(value);
  }
  // Handle HH:MM string format
  if (typeof value === 'string') {
    const timeRegex = /^([0-1]?[0-9]|2[0-3]):([0-5][0-9])$/;
    const match = value.match(timeRegex);
    if (match) {
      return parseInt(match[1]) * 60 + parseInt(match[2]);
    }
  }
  return null;
}

// Validate array of fixed events (need id, start, end)
function validateEvents(events: unknown): any[] | null {
  if (!Array.isArray(events)) return null;
  return events.filter(e => 
    e && typeof e === 'object' &&
    typeof e.id === 'string' &&
    typeof e.start === 'number' &&
    typeof e.end === 'number'
  ).slice(0, 100); // Limit to 100 events
}

// Validate array of tasks (need id, duration, priority)
function validateTasks(tasks: unknown): any[] | null {
  if (!Array.isArray(tasks)) return null;
  return tasks.filter(t => 
    t && typeof t === 'object' &&
    typeof t.id === 'string' &&
    typeof t.duration === 'number' && t.duration > 0 && t.duration <= 1440 &&
    typeof t.priority === 'number'
  ).slice(0, 50); // Limit to 50 tasks
}

serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { headers: corsHeaders });
  }

  try {
    const sessionToken = req.headers.get("x-session-token");
    if (!sessionToken) {
      return new Response(
        JSON.stringify({ error: "Authentication required" }),
        { status: 401, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    const supabase = createClient(
      Deno.env.get("SUPABASE_URL")!,
      Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!
    );

    // Validate session
    const { data: session, error: sessionError } = await supabase
      .from("sessions")
      .select("user_id, expires_at")
      .eq("session_token", sessionToken)
      .single();

    if (sessionError || !session) {
      return new Response(
        JSON.stringify({ error: "Invalid session" }),
        { status: 401, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    if (new Date(session.expires_at) < new Date()) {
      return new Response(
        JSON.stringify({ error: "Session expired" }),
        { status: 401, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    const body = await req.json();
    
    // Validate inputs
    const day_start = parseTimeToMinutes(body.day_start);
    const day_end = parseTimeToMinutes(body.day_end);
    const fixed_events = validateEvents(body.fixed_events);
    const tasks = validateTasks(body.tasks);

    if (day_start === null || day_end === null) {
      return new Response(
        JSON.stringify({ error: "Valid day_start and day_end times required (minutes or HH:MM format)" }),
        { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    if (fixed_events === null) {
      return new Response(
        JSON.stringify({ error: "fixed_events must be an array" }),
        { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    if (tasks === null) {
      return new Response(
        JSON.stringify({ error: "tasks must be an array" }),
        { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    // Call the external scheduling API with validated data
    const response = await fetch(SCHEDULER_API_URL, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        day_start,
        day_end,
        fixed_events,
        tasks,
      }),
    });

    if (!response.ok) {
      const errorId = generateErrorId();
      const errorText = await response.text();
      console.error(`[${errorId}] Scheduler API error: ${response.status}`, errorText);
      return new Response(
        JSON.stringify({ error: "Scheduling service temporarily unavailable" }),
        { status: 503, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    const result = await response.json();

    return new Response(
      JSON.stringify(result),
      { headers: { ...corsHeaders, "Content-Type": "application/json" } }
    );
  } catch (error: unknown) {
    const errorId = generateErrorId();
    console.error(`[${errorId}] Error in schedule-optimizer:`, error);
    return new Response(
      JSON.stringify({ error: "An unexpected error occurred" }),
      { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } }
    );
  }
});
