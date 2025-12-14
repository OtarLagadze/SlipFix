import { useState, useRef, useCallback } from "react";
import { WeekCalendar, WeekCalendarRef } from "@/components/WeekCalendar";
import { ChatDrawer } from "@/components/ChatDrawer";
import { CalendarEvent } from "@/hooks/useCalendarEvents";

const Index = () => {
  const [events, setEvents] = useState<CalendarEvent[]>([]);
  const calendarRef = useRef<WeekCalendarRef>(null);

  // Handlers for AI chat to manipulate events
  const handleAddEvent = useCallback((event: { 
    title: string; 
    startHour: number; 
    startMinute: number; 
    durationMinutes: number; 
    priority?: number;
    date?: Date;
    addToGoogle?: boolean;
  }) => {
    if (calendarRef.current?.addEventFromChat) {
      calendarRef.current.addEventFromChat(event);
    }
  }, []);

  const handleUpdateEvent = useCallback((title: string, updates: Partial<CalendarEvent>) => {
    if (calendarRef.current?.updateEventByTitle) {
      calendarRef.current.updateEventByTitle(title, updates);
    }
  }, []);

  const handleDeleteEvent = useCallback((title: string) => {
    if (calendarRef.current?.deleteEventByTitle) {
      calendarRef.current.deleteEventByTitle(title);
    }
  }, []);

  return (
    <>
      <title>Slipfix - AI Scheduling Assistant</title>
      <meta name="description" content="Intelligently plan, adapt, and optimize your time with Slipfix, your AI scheduling assistant." />
      
      <div className="h-screen flex flex-col">
        <WeekCalendar ref={calendarRef} onEventsChange={setEvents} />
        <ChatDrawer 
          events={events} 
          onAddEvent={handleAddEvent}
          onUpdateEvent={handleUpdateEvent}
          onDeleteEvent={handleDeleteEvent}
        />
      </div>
    </>
  );
};

export default Index;
