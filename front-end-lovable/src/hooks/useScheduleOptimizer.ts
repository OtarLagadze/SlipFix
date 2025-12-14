import { useState, useCallback } from "react";
import { CalendarEvent, EventColor } from "./useCalendarEvents";
import { toast } from "sonner";

// API types for the scheduler
interface SchedulerTask {
  id: string;
  duration: number;
  priority: number;
  fixed?: boolean;
}

interface SchedulerFixedEvent {
  id: string;
  start: number;
  end: number;
}

interface SchedulerRequest {
  day_start: number;
  day_end: number;
  fixed_events: SchedulerFixedEvent[];
  tasks: SchedulerTask[];
}

interface ScheduledItem {
  task_id: string;
  start: number;
  end: number;
  duration: number;
  changed: boolean;
}

interface ScheduleOption {
  label: string;
  schedule: ScheduledItem[];
}

interface SchedulerResponse {
  options: ScheduleOption[];
}

export interface PreviewEvent extends CalendarEvent {
  isChanged?: boolean;
  originalDuration?: number;
}

export interface ScheduleOptionPreview {
  label: string;
  events: PreviewEvent[];
  changedCount: number;
}

// Convert time in minutes from midnight to hours/minutes
function minutesToTime(minutes: number): { hour: number; minute: number } {
  return {
    hour: Math.floor(minutes / 60),
    minute: minutes % 60,
  };
}

// Convert hours/minutes to minutes from midnight
function timeToMinutes(hour: number, minute: number): number {
  return hour * 60 + minute;
}

import { getSessionToken } from "@/lib/auth";

export function useScheduleOptimizer() {
  const [isOptimizing, setIsOptimizing] = useState(false);
  const [scheduleOptions, setScheduleOptions] = useState<ScheduleOptionPreview[] | null>(null);
  const [originalEvents, setOriginalEvents] = useState<CalendarEvent[]>([]);
  const [targetDate, setTargetDate] = useState<Date | null>(null);

  // Convert calendar events to scheduler format
  const eventsToSchedulerFormat = useCallback((
    events: CalendarEvent[],
    dayStart: number,
    dayEnd: number
  ): { fixed_events: SchedulerFixedEvent[]; tasks: SchedulerTask[] } => {
    const fixed_events: SchedulerFixedEvent[] = [];
    const tasks: SchedulerTask[] = [];

    events.forEach((event) => {
      const eventStart = timeToMinutes(event.startHour, event.startMinute);
      const eventEnd = eventStart + event.durationMinutes;

      if (event.type === "fixed") {
        fixed_events.push({
          id: event.id,
          start: eventStart,
          end: eventEnd,
        });
      } else {
        // Use event's actual priority (1-5, lower = higher priority)
        // Invert since API expects higher number = higher priority
        const eventPriority = event.priority ?? 3;
        tasks.push({
          id: event.id,
          duration: event.durationMinutes,
          priority: 6 - eventPriority, // Convert: 1 (highest) -> 5, 5 (lowest) -> 1
          fixed: false,
        });
      }
    });

    return { fixed_events, tasks };
  }, []);

  // Convert scheduler response back to calendar events
  const schedulerToEvents = useCallback((
    scheduledItems: ScheduledItem[],
    originalEventsMap: Map<string, CalendarEvent>,
    date: Date
  ): PreviewEvent[] => {
    return scheduledItems.map(item => {
      const original = originalEventsMap.get(item.task_id);
      const { hour, minute } = minutesToTime(item.start);
      
      if (original) {
        return {
          ...original,
          startHour: hour,
          startMinute: minute,
          durationMinutes: item.duration,
          date: date,
          isChanged: item.changed,
          originalDuration: item.changed ? original.durationMinutes : undefined,
        };
      }

      // Fallback for new items (shouldn't happen normally)
      return {
        id: item.task_id,
        title: item.task_id,
        startHour: hour,
        startMinute: minute,
        durationMinutes: item.duration,
        type: "flexible" as const,
        dayIndex: date.getDay(),
        date: date,
        source: "local" as const,
        color: "default" as EventColor,
        isChanged: item.changed,
      };
    });
  }, []);

  // Optimize schedule - "Plan My Day"
  const planMyDay = useCallback(async (
    events: CalendarEvent[],
    date: Date,
    dayStartHour: number = 8,
    dayEndHour: number = 22
  ) => {
    setIsOptimizing(true);
    setTargetDate(date);
    
    try {
      const sessionToken = getSessionToken();
      if (!sessionToken) {
        throw new Error("Not authenticated");
      }

      // Filter events for the target date
      const dayEvents = events.filter(e => 
        e.date.toDateString() === date.toDateString()
      );

      setOriginalEvents(dayEvents);

      const dayStart = dayStartHour * 60;
      const dayEnd = dayEndHour * 60;

      const { fixed_events, tasks } = eventsToSchedulerFormat(dayEvents, dayStart, dayEnd);

      // If no tasks, nothing to optimize
      if (tasks.length === 0) {
        toast.info("No flexible events to optimize");
        setIsOptimizing(false);
        return;
      }

      const response = await fetch(
        `${import.meta.env.VITE_SUPABASE_URL}/functions/v1/schedule-optimizer`,
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "x-session-token": sessionToken,
          },
          body: JSON.stringify({
            day_start: dayStart,
            day_end: dayEnd,
            fixed_events,
            tasks,
          }),
        }
      );

      if (!response.ok) {
        const error = await response.json();
        throw new Error(error.error || "Failed to optimize schedule");
      }

      const result: SchedulerResponse = await response.json();

      // Create a map of original events for quick lookup
      const originalEventsMap = new Map(dayEvents.map(e => [e.id, e]));

      // Convert each option to preview format
      const previews: ScheduleOptionPreview[] = result.options.map(option => {
        const previewEvents = schedulerToEvents(option.schedule, originalEventsMap, date);
        return {
          label: option.label,
          events: previewEvents,
          changedCount: previewEvents.filter(e => e.isChanged).length,
        };
      });

      setScheduleOptions(previews);
      toast.success("Generated 3 schedule options");
    } catch (error) {
      console.error("Optimization failed:", error);
      toast.error(error instanceof Error ? error.message : "Failed to optimize");
      setScheduleOptions(null);
    } finally {
      setIsOptimizing(false);
    }
  }, [eventsToSchedulerFormat, schedulerToEvents]);

  // Recalculate from a specific event
  const recalculateAfterEvent = useCallback(async (
    allEvents: CalendarEvent[],
    fromEvent: CalendarEvent,
    dayEndHour: number = 22
  ) => {
    setIsOptimizing(true);
    const date = fromEvent.date;
    setTargetDate(date);

    try {
      const sessionToken = getSessionToken();
      if (!sessionToken) {
        throw new Error("Not authenticated");
      }

      // Filter events for the same day
      const dayEvents = allEvents.filter(e => 
        e.date.toDateString() === date.toDateString()
      );

      // Find events that start from the selected event onwards
      const fromEventStart = timeToMinutes(fromEvent.startHour, fromEvent.startMinute);
      
      const eventsToRecalculate = dayEvents.filter(e => {
        const eventStart = timeToMinutes(e.startHour, e.startMinute);
        return eventStart >= fromEventStart;
      });

      const eventsToKeep = dayEvents.filter(e => {
        const eventStart = timeToMinutes(e.startHour, e.startMinute);
        return eventStart < fromEventStart;
      });

      setOriginalEvents(eventsToRecalculate);

      // Calculate recalculation window
      const dayStart = fromEventStart;
      const dayEnd = dayEndHour * 60;

      // Events before the recalculation window become fixed
      const fixed_events: SchedulerFixedEvent[] = eventsToKeep.map(e => ({
        id: e.id,
        start: timeToMinutes(e.startHour, e.startMinute),
        end: timeToMinutes(e.startHour, e.startMinute) + e.durationMinutes,
      }));

      // Events in the recalculation window become tasks (unless fixed type)
      const tasks: SchedulerTask[] = [];
      const additionalFixed: SchedulerFixedEvent[] = [];

      eventsToRecalculate.forEach((event) => {
        const eventStart = timeToMinutes(event.startHour, event.startMinute);
        const eventEnd = eventStart + event.durationMinutes;

        if (event.type === "fixed") {
          additionalFixed.push({
            id: event.id,
            start: eventStart,
            end: eventEnd,
          });
        } else {
          // Use event's actual priority (1-5, lower = higher priority)
          const eventPriority = event.priority ?? 3;
          tasks.push({
            id: event.id,
            duration: event.durationMinutes,
            priority: 6 - eventPriority, // Convert: 1 (highest) -> 5, 5 (lowest) -> 1
            fixed: false,
          });
        }
      });

      if (tasks.length === 0) {
        toast.info("No flexible events to recalculate");
        setIsOptimizing(false);
        return;
      }

      const response = await fetch(
        `${import.meta.env.VITE_SUPABASE_URL}/functions/v1/schedule-optimizer`,
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "x-session-token": sessionToken,
          },
          body: JSON.stringify({
            day_start: dayStart,
            day_end: dayEnd,
            fixed_events: [...fixed_events, ...additionalFixed],
            tasks,
          }),
        }
      );

      if (!response.ok) {
        const error = await response.json();
        throw new Error(error.error || "Failed to recalculate schedule");
      }

      const result: SchedulerResponse = await response.json();

      // Create a map of original events
      const originalEventsMap = new Map(eventsToRecalculate.map(e => [e.id, e]));

      // Convert each option to preview format
      const previews: ScheduleOptionPreview[] = result.options.map(option => {
        const previewEvents = schedulerToEvents(option.schedule, originalEventsMap, date);
        return {
          label: option.label,
          events: previewEvents,
          changedCount: previewEvents.filter(e => e.isChanged).length,
        };
      });

      setScheduleOptions(previews);
      toast.success("Generated recovery options");
    } catch (error) {
      console.error("Recalculation failed:", error);
      toast.error(error instanceof Error ? error.message : "Failed to recalculate");
      setScheduleOptions(null);
    } finally {
      setIsOptimizing(false);
    }
  }, [schedulerToEvents]);

  // Clear options (when modal is closed)
  const clearOptions = useCallback(() => {
    setScheduleOptions(null);
    setOriginalEvents([]);
    setTargetDate(null);
  }, []);

  return {
    isOptimizing,
    scheduleOptions,
    originalEvents,
    targetDate,
    planMyDay,
    recalculateAfterEvent,
    clearOptions,
  };
}
