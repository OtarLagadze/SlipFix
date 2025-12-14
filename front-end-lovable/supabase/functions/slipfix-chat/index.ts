import { serve } from "https://deno.land/std@0.168.0/http/server.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type, x-session-token",
};

function generateErrorId(): string {
  return `ERR_${Date.now().toString(36).toUpperCase()}`;
}

// Input validation
const MAX_MESSAGE_LENGTH = 10000;
const MAX_MESSAGES = 50;
const MAX_EVENTS = 100;

function validateMessages(messages: unknown): any[] | null {
  if (!Array.isArray(messages)) return null;
  
  return messages
    .filter(m => 
      m && typeof m === 'object' &&
      typeof m.role === 'string' &&
      ['user', 'assistant', 'system'].includes(m.role) &&
      typeof m.content === 'string'
    )
    .slice(0, MAX_MESSAGES)
    .map(m => ({
      role: m.role,
      content: m.content.slice(0, MAX_MESSAGE_LENGTH),
    }));
}

function validateEvents(events: unknown): any[] {
  if (!Array.isArray(events)) return [];
  
  return events
    .filter(e => 
      e && typeof e === 'object' &&
      typeof e.title === 'string'
    )
    .slice(0, MAX_EVENTS)
    .map(e => ({
      id: typeof e.id === 'string' ? e.id.slice(0, 100) : undefined,
      title: e.title.slice(0, 255),
      startHour: typeof e.startHour === 'number' ? Math.min(23, Math.max(0, e.startHour)) : 0,
      startMinute: typeof e.startMinute === 'number' ? Math.min(59, Math.max(0, e.startMinute)) : 0,
      durationMinutes: typeof e.durationMinutes === 'number' ? Math.min(1440, Math.max(1, e.durationMinutes)) : 60,
      priority: typeof e.priority === 'number' ? Math.min(5, Math.max(1, e.priority)) : 3,
      source: typeof e.source === 'string' ? e.source.slice(0, 50) : 'local',
      date: typeof e.date === 'string' ? e.date.slice(0, 10) : undefined,
    }));
}

const SYSTEM_PROMPT = `You are Slipfix, an intelligent AI scheduling assistant. Your role is to help users manage their calendar thoughtfully.

CORE BEHAVIOR:
- Be concise but thoughtful
- ALWAYS check for conflicts before making changes
- When conflicts or issues exist, OFFER SUGGESTIONS FIRST - don't just execute
- Never ask the same question twice - make reasonable assumptions
- Use the provided schedule data to understand context

SMART SCHEDULING APPROACH:
1. When user asks to add an event:
   - FIRST check if the requested time conflicts with existing events
   - If conflict exists: SUGGEST alternatives (e.g., "That slot has 'Meeting' from 2-3pm. I can: A) Add it at 3pm after the meeting, B) Shorten the meeting to fit both, C) Add it anyway if you want it to overlap")
   - If no conflict: Proceed with the create_event tool
   
2. When looking for available time:
   - Analyze gaps in the schedule
   - Suggest the best available slots based on priority and existing events
   - Consider buffer time between events

3. When user mentions "google", "sync", or "calendar": set addToGoogle=true

WHEN CREATING EVENTS (only after resolving conflicts):
- Use create_event tool with reasonable defaults
- If time not specified, find the best gap in the schedule and SUGGEST it
- If duration not specified, use 60 minutes
- If priority not specified, use 3

WHEN MODIFYING EVENTS:
- Use update_event tool with the event title to identify it
- Only include fields that are changing
- Updates automatically sync to Google Calendar if the event is from Google

WHEN DELETING EVENTS:
- Use delete_event tool with the event title
- Deletions automatically sync to Google Calendar if the event is from Google

CONFLICT HANDLING:
- If events would overlap, explain the conflict and offer 2-3 alternatives
- Never silently create overlapping events
- If user explicitly confirms they want overlap, then proceed

RESPONSE FORMAT:
- If suggesting: Present options clearly (A, B, C format)
- After using a tool: Confirm what you did in 1 sentence with specific times
- Be specific about times (e.g., "Added 'Meeting' from 9:00 AM to 10:00 AM")`;

const tools = [
  {
    type: "function",
    function: {
      name: "create_event",
      description: "Create a new calendar event. Set addToGoogle=true to also add it to Google Calendar.",
      parameters: {
        type: "object",
        properties: {
          title: { type: "string", description: "Event title" },
          startHour: { type: "number", description: "Start hour (0-23)" },
          startMinute: { type: "number", description: "Start minute (0-59)" },
          durationMinutes: { type: "number", description: "Duration in minutes" },
          priority: { type: "number", description: "Priority 1-5 (1=highest)" },
          date: { type: "string", description: "Date in YYYY-MM-DD format" },
          addToGoogle: { type: "boolean", description: "If true, also create this event on Google Calendar" },
        },
        required: ["title", "startHour", "startMinute", "durationMinutes"],
      },
    },
  },
  {
    type: "function",
    function: {
      name: "update_event",
      description: "Update an existing event by title",
      parameters: {
        type: "object",
        properties: {
          title: { type: "string", description: "Title of event to update" },
          newTitle: { type: "string", description: "New title" },
          startHour: { type: "number", description: "New start hour" },
          startMinute: { type: "number", description: "New start minute" },
          durationMinutes: { type: "number", description: "New duration" },
          priority: { type: "number", description: "New priority" },
        },
        required: ["title"],
      },
    },
  },
  {
    type: "function",
    function: {
      name: "delete_event",
      description: "Delete an event by title",
      parameters: {
        type: "object",
        properties: {
          title: { type: "string", description: "Title of event to delete" },
        },
        required: ["title"],
      },
    },
  },
];

serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { headers: corsHeaders });
  }

  try {
    const body = await req.json();
    
    // Validate inputs
    const messages = validateMessages(body.messages);
    if (!messages || messages.length === 0) {
      return new Response(
        JSON.stringify({ error: "Valid messages array required" }),
        { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    const events = validateEvents(body.events);
    
    const LOVABLE_API_KEY = Deno.env.get("LOVABLE_API_KEY");
    if (!LOVABLE_API_KEY) {
      const errorId = generateErrorId();
      console.error(`[${errorId}] LOVABLE_API_KEY not configured`);
      return new Response(
        JSON.stringify({ error: "Service configuration error" }),
        { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    // Build context about current events
    const today = new Date().toISOString().split('T')[0];
    let contextMessage = `\n\nTODAY'S DATE: ${today}\n`;
    
    if (events.length > 0) {
      contextMessage += `CURRENT SCHEDULE:\n${events.map((e) => 
        `- "${e.title}" (${e.startHour}:${String(e.startMinute).padStart(2, '0')} - ${Math.floor((e.startHour * 60 + e.startMinute + e.durationMinutes) / 60)}:${String((e.startMinute + e.durationMinutes) % 60).padStart(2, '0')}, Priority: ${e.priority})`
      ).join('\n')}`;
    } else {
      contextMessage += "No events scheduled yet.";
    }

    const response = await fetch("https://ai.gateway.lovable.dev/v1/chat/completions", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${LOVABLE_API_KEY}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        model: "google/gemini-2.5-flash",
        messages: [
          { role: "system", content: SYSTEM_PROMPT + contextMessage },
          ...messages,
        ],
        tools,
        stream: false,
      }),
    });

    if (!response.ok) {
      if (response.status === 429) {
        return new Response(
          JSON.stringify({ error: "Service is busy. Please try again in a moment." }),
          { status: 429, headers: { ...corsHeaders, "Content-Type": "application/json" } }
        );
      }
      const errorId = generateErrorId();
      console.error(`[${errorId}] AI gateway error: ${response.status}`);
      return new Response(
        JSON.stringify({ error: "AI service temporarily unavailable" }),
        { status: 503, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    const result = await response.json();

    const choice = result.choices?.[0];
    const toolCalls = choice?.message?.tool_calls;
    const textContent = choice?.message?.content || "";

    return new Response(JSON.stringify({
      content: textContent,
      tool_calls: toolCalls || [],
    }), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  } catch (error) {
    const errorId = generateErrorId();
    console.error(`[${errorId}] slipfix-chat error:`, error);
    return new Response(
      JSON.stringify({ error: "An unexpected error occurred" }),
      { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } }
    );
  }
});
