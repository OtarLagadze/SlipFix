import { useState, useEffect, useCallback } from "react";
import { 
  getEvents, 
  syncGoogleCalendar, 
  createEvent as createEventApi,
  updateEvent as updateEventApi,
  deleteEventApi,
  CalendarEvent as DbEvent 
} from "@/lib/google-calendar";
import { toast } from "sonner";

export type EventColor = "red" | "orange" | "yellow" | "green" | "blue" | "purple" | "pink" | "default";

export interface CalendarEvent {
  id: string;
  title: string;
  startHour: number;
  startMinute: number;
  durationMinutes: number;
  type: "fixed" | "flexible";
  dayIndex: number;
  location?: string;
  date: Date;
  source: "local" | "google";
  googleEventId?: string | null;
  color: EventColor;
  description?: string;
  priority?: number; // 1-5, 1 being highest priority
}

export interface Schedule {
  id: string;
  name: string;
  color: string;
  source: "local" | "google";
  enabled: boolean;
}

const DEFAULT_SCHEDULES: Schedule[] = [
  { id: "local", name: "My Schedule", color: "hsl(var(--primary))", source: "local", enabled: true },
];

// Convert database event to calendar event format
function dbEventToCalendarEvent(dbEvent: DbEvent): CalendarEvent {
  const startTime = new Date(dbEvent.start_time);
  const endTime = new Date(dbEvent.end_time);
  
  const durationMinutes = Math.round((endTime.getTime() - startTime.getTime()) / (1000 * 60));
  
  return {
    id: dbEvent.id,
    title: dbEvent.title,
    startHour: startTime.getHours(),
    startMinute: startTime.getMinutes(),
    durationMinutes,
    type: dbEvent.event_type === "fixed" ? "fixed" : "flexible",
    dayIndex: startTime.getDay(),
    location: dbEvent.location || undefined,
    date: startTime,
    source: dbEvent.google_event_id ? "google" : "local",
    googleEventId: dbEvent.google_event_id,
    color: (dbEvent.color as EventColor) || "default",
    description: dbEvent.description || undefined,
  };
}

// Get events for a specific week
function filterEventsForWeek(events: CalendarEvent[], weekStart: Date): CalendarEvent[] {
  const weekEnd = new Date(weekStart);
  weekEnd.setDate(weekEnd.getDate() + 7);
  
  return events.filter(event => {
    return event.date >= weekStart && event.date < weekEnd;
  });
}

export function useCalendarEvents(weekStart: Date) {
  const [allEvents, setAllEvents] = useState<CalendarEvent[]>([]);
  const [schedules, setSchedules] = useState<Schedule[]>(DEFAULT_SCHEDULES);
  const [isLoading, setIsLoading] = useState(true);
  const [isSyncing, setIsSyncing] = useState(false);

  // Fetch events from database
  const fetchEvents = useCallback(async () => {
    try {
      const start = new Date();
      start.setMonth(start.getMonth() - 1);
      const end = new Date();
      end.setMonth(end.getMonth() + 2);
      
      const dbEvents = await getEvents(start.toISOString(), end.toISOString());
      
      const calendarEvents = dbEvents.map(e => dbEventToCalendarEvent(e));
      
      setAllEvents(calendarEvents);
      
      // Check if we have Google events and add Google schedule
      const hasGoogleEvents = dbEvents.some(e => e.google_event_id);
      if (hasGoogleEvents && !schedules.find(s => s.id === "google")) {
        setSchedules(prev => [
          ...prev,
          { id: "google", name: "Google Calendar", color: "hsl(var(--schedule-google))", source: "google", enabled: true }
        ]);
      }
    } catch (error) {
      console.error("Failed to fetch events:", error);
    } finally {
      setIsLoading(false);
    }
  }, [schedules]);

  // Initial fetch
  useEffect(() => {
    fetchEvents();
  }, []);

  // Sync with Google Calendar
  const syncGoogle = useCallback(async () => {
    setIsSyncing(true);
    try {
      const result = await syncGoogleCalendar();
      toast.success(`Synced: ${result.created} new, ${result.updated} updated`);
      
      if (!schedules.find(s => s.id === "google")) {
        setSchedules(prev => [
          ...prev,
          { id: "google", name: "Google Calendar", color: "hsl(var(--schedule-google))", source: "google", enabled: true }
        ]);
      }
      
      await fetchEvents();
    } catch (error) {
      console.error("Sync failed:", error);
      toast.error(error instanceof Error ? error.message : "Sync failed");
    } finally {
      setIsSyncing(false);
    }
  }, [fetchEvents, schedules]);

  // Get events filtered by enabled schedules and current week
  const getWeekEvents = useCallback((weekStart: Date): CalendarEvent[] => {
    const enabledSources = schedules.filter(s => s.enabled).map(s => s.source);
    const filtered = allEvents.filter(e => enabledSources.includes(e.source));
    return filterEventsForWeek(filtered, weekStart);
  }, [allEvents, schedules]);

  // Toggle schedule visibility
  const toggleSchedule = useCallback((scheduleId: string) => {
    setSchedules(prev => prev.map(s => 
      s.id === scheduleId ? { ...s, enabled: !s.enabled } : s
    ));
  }, []);

  // Add event
  const addEvent = useCallback(async (event: CalendarEvent) => {
    try {
      const startDate = new Date(event.date);
      startDate.setHours(event.startHour, event.startMinute, 0, 0);
      
      const endDate = new Date(startDate);
      endDate.setMinutes(endDate.getMinutes() + event.durationMinutes);

      const createOnGoogle = event.source === "google";
      
      const newEvent = await createEventApi({
        title: event.title,
        description: event.description,
        start_time: startDate.toISOString(),
        end_time: endDate.toISOString(),
        location: event.location,
        event_type: event.type,
        color: event.color,
        create_on_google: createOnGoogle,
      });

      setAllEvents(prev => [...prev, dbEventToCalendarEvent(newEvent)]);
      
      if (createOnGoogle) {
        toast.success("Event created & added to Google Calendar");
      } else {
        toast.success("Event created");
      }
    } catch (error) {
      console.error("Failed to create event:", error);
      toast.error("Failed to create event");
    }
  }, []);

  // Update event (also syncs to Google) - optimistic update for instant feedback
  const updateEvent = useCallback(async (updatedEvent: CalendarEvent) => {
    // Optimistic update - update state immediately
    const previousEvents = allEvents;
    setAllEvents(prev => prev.map(e => e.id === updatedEvent.id ? updatedEvent : e));
    
    try {
      const startDate = new Date(updatedEvent.date);
      startDate.setHours(updatedEvent.startHour, updatedEvent.startMinute, 0, 0);
      
      const endDate = new Date(startDate);
      endDate.setMinutes(endDate.getMinutes() + updatedEvent.durationMinutes);

      await updateEventApi(updatedEvent.id, {
        title: updatedEvent.title,
        description: updatedEvent.description,
        start_time: startDate.toISOString(),
        end_time: endDate.toISOString(),
        location: updatedEvent.location,
        event_type: updatedEvent.type,
        color: updatedEvent.color,
      });
      
      if (updatedEvent.source === "google") {
        toast.success("Event updated & synced to Google");
      } else {
        toast.success("Event updated");
      }
    } catch (error) {
      // Rollback on error
      setAllEvents(previousEvents);
      console.error("Failed to update event:", error);
      toast.error("Failed to update event");
    }
  }, [allEvents]);

  // Delete event (also deletes from Google)
  const deleteEvent = useCallback(async (eventId: string) => {
    const event = allEvents.find(e => e.id === eventId);
    try {
      await deleteEventApi(eventId);
      setAllEvents(prev => prev.filter(e => e.id !== eventId));
      
      if (event?.source === "google") {
        toast.success("Event deleted from both calendars");
      } else {
        toast.success("Event deleted");
      }
    } catch (error) {
      console.error("Failed to delete event:", error);
      toast.error("Failed to delete event");
    }
  }, [allEvents]);

  return {
    events: getWeekEvents(weekStart),
    allEvents,
    schedules,
    isLoading,
    isSyncing,
    fetchEvents,
    syncGoogle,
    toggleSchedule,
    addEvent,
    updateEvent,
    deleteEvent,
  };
}
