import { useState, useRef, useCallback, forwardRef, useImperativeHandle } from "react";
import { Button } from "@/components/ui/button";
import { ChevronLeft, ChevronRight, Plus, Calendar, LayoutGrid, LogOut, Loader2 } from "lucide-react";
import { cn } from "@/lib/utils";
import { EventCard } from "@/components/EventCard";
import { EventEditModal } from "@/components/EventEditModal";
import { useAuth } from "@/contexts/AuthContext";
import { GoogleCalendarConnect } from "@/components/GoogleCalendarConnect";
import { ScheduleManager } from "@/components/ScheduleManager";
import { useCalendarEvents, CalendarEvent, EventColor } from "@/hooks/useCalendarEvents";
import { useScheduleOptimizer, PreviewEvent } from "@/hooks/useScheduleOptimizer";
import { ScheduleOptionsModal } from "@/components/ScheduleOptionsModal";
import { PlanMyDayButton } from "@/components/PlanMyDayButton";
import { toast } from "sonner";

const HOURS = Array.from({ length: 24 }, (_, i) => i); // Full 24 hours
const DAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const FULL_DAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
const HOUR_HEIGHT = 48; // Slightly smaller to fit more hours

export interface WeekCalendarRef {
  getAllEvents: () => CalendarEvent[];
  addEventFromChat: (event: { title: string; startHour: number; startMinute: number; durationMinutes: number; priority?: number; date?: Date; addToGoogle?: boolean }) => void;
  updateEventByTitle: (title: string, updates: Partial<CalendarEvent>) => void;
  deleteEventByTitle: (title: string) => void;
}

interface WeekCalendarProps {
  onEventsChange?: (events: CalendarEvent[]) => void;
}

export const WeekCalendar = forwardRef<WeekCalendarRef, WeekCalendarProps>(
  ({ onEventsChange }, ref) => {
  const [currentDate, setCurrentDate] = useState(new Date());
  const [selectedEvent, setSelectedEvent] = useState<CalendarEvent | null>(null);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [isNewEvent, setIsNewEvent] = useState(false);
  const [viewMode, setViewMode] = useState<"week" | "day">("week");
  const [selectedDayIndex, setSelectedDayIndex] = useState(new Date().getDay());
  const [draggedEvent, setDraggedEvent] = useState<CalendarEvent | null>(null);
  const [dragOffset, setDragOffset] = useState({ x: 0, y: 0 });
  const [isOptionsModalOpen, setIsOptionsModalOpen] = useState(false);
  const [optionsMode, setOptionsMode] = useState<"plan" | "recalculate">("plan");
  const [isApplyingSchedule, setIsApplyingSchedule] = useState(false);
  
  const scrollContainerRef = useRef<HTMLDivElement>(null);
  const gridContainerRef = useRef<HTMLDivElement>(null);
  const { user, logout } = useAuth();

  const getWeekStart = (date: Date) => {
    const d = new Date(date);
    const day = d.getDay();
    d.setDate(d.getDate() - day);
    d.setHours(0, 0, 0, 0);
    return d;
  };

  const weekStart = getWeekStart(currentDate);

  const {
    events,
    allEvents,
    schedules,
    isLoading,
    isSyncing,
    addEvent,
    updateEvent,
    deleteEvent,
    toggleSchedule,
    syncGoogle,
  } = useCalendarEvents(weekStart);

  // Expose methods to parent via ref
  useImperativeHandle(ref, () => ({
    getAllEvents: () => allEvents,
    addEventFromChat: (eventData: { title: string; startHour: number; startMinute: number; durationMinutes: number; priority?: number; date?: Date; addToGoogle?: boolean }) => {
      const eventDate = eventData.date || new Date();
      const newEvent: CalendarEvent = {
        id: `temp-${Date.now()}`,
        title: eventData.title,
        startHour: eventData.startHour,
        startMinute: eventData.startMinute,
        durationMinutes: eventData.durationMinutes,
        type: "flexible",
        dayIndex: eventDate.getDay(),
        date: eventDate,
        source: eventData.addToGoogle ? "google" : "local",
        color: "default",
        priority: eventData.priority || 3,
      };
      addEvent(newEvent);
    },
    updateEventByTitle: (title: string, updates: Partial<CalendarEvent>) => {
      const event = allEvents.find(e => e.title.toLowerCase() === title.toLowerCase());
      if (event) {
        updateEvent({ ...event, ...updates });
      } else {
        toast.error(`Event "${title}" not found`);
      }
    },
    deleteEventByTitle: (title: string) => {
      const event = allEvents.find(e => e.title.toLowerCase() === title.toLowerCase());
      if (event) {
        deleteEvent(event.id);
      } else {
        toast.error(`Event "${title}" not found`);
      }
    },
  }), [allEvents, addEvent, updateEvent, deleteEvent]);

  // Notify parent when events change
  if (onEventsChange && allEvents.length > 0) {
    onEventsChange(allEvents);
  }

  const {
    isOptimizing,
    scheduleOptions,
    targetDate,
    planMyDay,
    recalculateAfterEvent,
    clearOptions,
  } = useScheduleOptimizer();

  const weekDates = Array.from({ length: 7 }, (_, i) => {
    const d = new Date(weekStart);
    d.setDate(d.getDate() + i);
    return d;
  });

  const goToToday = () => {
    setCurrentDate(new Date());
    setSelectedDayIndex(new Date().getDay());
  };

  const goToPrevious = () => {
    const d = new Date(currentDate);
    d.setDate(d.getDate() - (viewMode === "week" ? 7 : 1));
    setCurrentDate(d);
    if (viewMode === "day") {
      setSelectedDayIndex(d.getDay());
    }
  };

  const goToNext = () => {
    const d = new Date(currentDate);
    d.setDate(d.getDate() + (viewMode === "week" ? 7 : 1));
    setCurrentDate(d);
    if (viewMode === "day") {
      setSelectedDayIndex(d.getDay());
    }
  };

  const isToday = (date: Date) => {
    const today = new Date();
    return (
      date.getDate() === today.getDate() &&
      date.getMonth() === today.getMonth() &&
      date.getFullYear() === today.getFullYear()
    );
  };

  const isSameDay = (date1: Date, date2: Date) => {
    return (
      date1.getDate() === date2.getDate() &&
      date1.getMonth() === date2.getMonth() &&
      date1.getFullYear() === date2.getFullYear()
    );
  };

  const formatTime = (hour: number) => {
    const period = hour >= 12 ? "PM" : "AM";
    const displayHour = hour > 12 ? hour - 12 : hour === 0 ? 12 : hour;
    return `${displayHour} ${period}`;
  };

  const getEventStyle = (event: CalendarEvent) => {
    const topOffset = event.startHour * HOUR_HEIGHT + (event.startMinute / 60) * HOUR_HEIGHT;
    const height = (event.durationMinutes / 60) * HOUR_HEIGHT;
    return {
      top: `${topOffset}px`,
      height: `${Math.max(height - 2, 20)}px`,
    };
  };

  const handleTimeSlotClick = (date: Date, hour: number, minute: number = 0) => {
    const newEvent: CalendarEvent = {
      id: `new-${Date.now()}`,
      title: "",
      startHour: hour,
      startMinute: minute,
      durationMinutes: 60,
      type: "flexible",
      dayIndex: date.getDay(),
      date: date,
      source: "local",
      color: "default",
    };
    setSelectedEvent(newEvent);
    setIsNewEvent(true);
    setIsModalOpen(true);
  };

  const handleAddEvent = () => {
    const targetDate = viewMode === "day" ? weekDates[selectedDayIndex] : weekDates[1];
    handleTimeSlotClick(targetDate, 9, 0);
  };

  const handleEventClick = (event: CalendarEvent) => {
    setSelectedEvent(event);
    setIsNewEvent(false);
    setIsModalOpen(true);
  };

  const handleSaveEvent = async (updatedEvent: CalendarEvent) => {
    if (isNewEvent) {
      await addEvent(updatedEvent);
    } else {
      await updateEvent(updatedEvent);
    }
  };

  const handleDeleteEvent = (eventId: string) => {
    deleteEvent(eventId);
  };

  // Schedule optimization handlers
  const handlePlanMyDay = () => {
    const targetDate = viewMode === "day" ? weekDates[selectedDayIndex] : new Date();
    setOptionsMode("plan");
    planMyDay(allEvents, targetDate);
    setIsOptionsModalOpen(true);
  };

  const handleRecalculateAfter = (event: CalendarEvent) => {
    setOptionsMode("recalculate");
    recalculateAfterEvent(allEvents, event);
    setIsOptionsModalOpen(true);
    setIsModalOpen(false);
  };

  const handleApplySchedule = async (previewEvents: PreviewEvent[]) => {
    setIsApplyingSchedule(true);
    try {
      // Update each event in the schedule
      for (const event of previewEvents) {
        const { isChanged, originalDuration, ...calendarEvent } = event;
        await updateEvent(calendarEvent as CalendarEvent);
      }
      toast.success("Schedule applied successfully!");
      setIsOptionsModalOpen(false);
      clearOptions();
    } catch (error) {
      console.error("Failed to apply schedule:", error);
      toast.error("Failed to apply schedule");
    } finally {
      setIsApplyingSchedule(false);
    }
  };

  const handleDayClick = (dayIndex: number) => {
    if (viewMode === "week") {
      setViewMode("day");
      setSelectedDayIndex(dayIndex);
      const newDate = new Date(weekDates[dayIndex]);
      setCurrentDate(newDate);
    }
  };

  // Drag and Drop handlers
  const handleDragStart = useCallback((event: CalendarEvent, e: React.DragEvent) => {
    setDraggedEvent(event);
    const rect = (e.target as HTMLElement).getBoundingClientRect();
    setDragOffset({ 
      x: e.clientX - rect.left, 
      y: e.clientY - rect.top 
    });
    e.dataTransfer.effectAllowed = "move";
    e.dataTransfer.setData("text/plain", event.id);
  }, []);

  const handleDragOver = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    e.dataTransfer.dropEffect = "move";
  }, []);

  const handleDrop = useCallback((date: Date, e: React.DragEvent) => {
    e.preventDefault();
    if (!draggedEvent || !gridContainerRef.current) return;

    const gridRect = e.currentTarget.getBoundingClientRect();
    const relativeY = e.clientY - gridRect.top - dragOffset.y + (e.currentTarget.scrollTop || 0);
    
    // Calculate hour and minute from drop position (starts from 0, not 6)
    const totalMinutes = Math.floor((relativeY / HOUR_HEIGHT) * 60);
    const snappedMinutes = Math.round(totalMinutes / 15) * 15;
    const newHour = Math.floor(snappedMinutes / 60);
    const newMinute = snappedMinutes % 60;

    const clampedHour = Math.max(0, Math.min(23, newHour));

    const updatedEvent: CalendarEvent = {
      ...draggedEvent,
      date: date,
      dayIndex: date.getDay(),
      startHour: clampedHour,
      startMinute: newMinute,
    };

    updateEvent(updatedEvent);
    setDraggedEvent(null);
  }, [draggedEvent, dragOffset, updateEvent]);

  const getDisplayEvents = (date: Date) => {
    return events.filter(event => isSameDay(event.date, date));
  };

  // Calculate overlapping events
  const getEventColumns = (dayEvents: CalendarEvent[]) => {
    const sorted = [...dayEvents].sort((a, b) => 
      (a.startHour * 60 + a.startMinute) - (b.startHour * 60 + b.startMinute)
    );
    
    const columns: CalendarEvent[][] = [];
    
    for (const event of sorted) {
      const eventStart = event.startHour * 60 + event.startMinute;
      const eventEnd = eventStart + event.durationMinutes;
      
      let placed = false;
      for (const column of columns) {
        const lastInColumn = column[column.length - 1];
        const lastEnd = lastInColumn.startHour * 60 + lastInColumn.startMinute + lastInColumn.durationMinutes;
        
        if (eventStart >= lastEnd) {
          column.push(event);
          placed = true;
          break;
        }
      }
      
      if (!placed) {
        columns.push([event]);
      }
    }
    
    return columns;
  };

  const renderDayColumn = (dayIndex: number, date: Date, isOnlyColumn = false) => {
    const dayEvents = getDisplayEvents(date);
    const columns = getEventColumns(dayEvents);
    const totalColumns = columns.length || 1;
    
    return (
      <div
        key={dayIndex}
        className={cn(
          "flex flex-col relative",
          isOnlyColumn ? "flex-1" : "flex-1 min-w-[140px]",
          isToday(date) && "bg-primary/[0.02]"
        )}
      >
        {/* Day Header */}
        <div
          className={cn(
            "h-12 sm:h-16 border-b border-r border-border flex flex-col items-center justify-center px-1 sm:px-2 flex-shrink-0 sticky top-0 z-30",
            "cursor-pointer hover:bg-muted/50 transition-colors",
            isToday(date) ? "bg-primary/10" : "bg-card"
          )}
          onClick={() => handleDayClick(dayIndex)}
        >
          <span className="text-[10px] sm:text-xs font-medium text-muted-foreground uppercase tracking-wider">
            {DAYS[dayIndex]}
          </span>
          <span
            className={cn(
              "text-lg sm:text-xl font-serif mt-0.5 transition-all",
              isToday(date)
                ? "w-6 h-6 sm:w-8 sm:h-8 rounded-full bg-primary text-primary-foreground flex items-center justify-center text-sm sm:text-xl"
                : "text-foreground"
            )}
          >
            {date.getDate()}
          </span>
        </div>

        {/* Time Slots */}
        <div 
          className="relative flex-1 border-r border-border"
          onDragOver={handleDragOver}
          onDrop={(e) => handleDrop(date, e)}
        >
          {/* Hour grid lines - clickable */}
          {HOURS.map((hour) => (
            <div
              key={hour}
              className="border-b border-border/40 cursor-pointer hover:bg-muted/30 transition-colors relative"
              style={{ height: `${HOUR_HEIGHT}px` }}
              onClick={() => handleTimeSlotClick(date, hour)}
            >
              {/* Half-hour line */}
              <div className="absolute top-1/2 left-0 right-0 border-t border-border/20" />
            </div>
          ))}

          {/* Events - rendered with proper z-index to stay below header */}
          <div className="absolute inset-0 z-10 pointer-events-none">
            {columns.map((column, colIndex) =>
              column.map((event) => {
                const width = isOnlyColumn 
                  ? `calc(${100 / totalColumns}% - 8px)` 
                  : `calc(${100 / totalColumns}% - 4px)`;
                const left = `calc(${(colIndex / totalColumns) * 100}% + 2px)`;
                
                return (
                  <EventCard
                    key={event.id}
                    event={event}
                    style={{
                      ...getEventStyle(event),
                      width,
                      left,
                      right: 'auto',
                    }}
                    onClick={() => handleEventClick(event)}
                    onDragStart={(e) => handleDragStart(event, e)}
                    isDragging={draggedEvent?.id === event.id}
                  />
                );
              })
            )}
          </div>
        </div>
      </div>
    );
  };

  const displayDate = viewMode === "day" 
    ? weekDates[selectedDayIndex] 
    : currentDate;

  const formatHeaderDate = () => {
    if (viewMode === "day") {
      return `${FULL_DAYS[selectedDayIndex]}, ${displayDate.toLocaleDateString("en-US", { 
        month: "long", 
        day: "numeric",
        year: "numeric"
      })}`;
    }
    const endDate = weekDates[6];
    if (weekStart.getMonth() === endDate.getMonth()) {
      return `${weekStart.toLocaleDateString("en-US", { month: "long" })} ${weekStart.getDate()} - ${endDate.getDate()}, ${weekStart.getFullYear()}`;
    }
    return `${weekStart.toLocaleDateString("en-US", { month: "short", day: "numeric" })} - ${endDate.toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" })}`;
  };

  return (
    <div className="flex-1 flex flex-col bg-card overflow-hidden">
      {/* Header - Mobile Optimized */}
      <header className="flex flex-col sm:flex-row sm:items-center sm:justify-between px-3 sm:px-6 py-2 sm:py-4 border-b border-border bg-background/80 backdrop-blur-sm flex-shrink-0 z-30 gap-2">
        {/* Top row - Navigation */}
        <div className="flex items-center justify-between sm:justify-start gap-2 sm:gap-4">
          <div className="flex items-center gap-1">
            <Button variant="ghost" size="icon" onClick={goToPrevious} className="h-8 w-8">
              <ChevronLeft className="w-4 h-4" />
            </Button>
            <Button variant="ghost" size="icon" onClick={goToNext} className="h-8 w-8">
              <ChevronRight className="w-4 h-4" />
            </Button>
          </div>

          <Button variant="outline" size="sm" onClick={goToToday} className="text-xs h-8">
            Today
          </Button>

          <h2 className="text-sm sm:text-lg font-serif text-foreground truncate">
            {formatHeaderDate()}
          </h2>

          {isLoading && <Loader2 className="w-4 h-4 animate-spin text-muted-foreground" />}
        </div>
        
        {/* Bottom row - Actions */}
        <div className="flex items-center justify-between sm:justify-end gap-2">
          {/* View Toggle - compact on mobile */}
          <div className="flex items-center border border-border rounded-lg overflow-hidden">
            <Button
              variant={viewMode === "day" ? "secondary" : "ghost"}
              size="sm"
              onClick={() => setViewMode("day")}
              className="rounded-none border-0 h-8 px-2 sm:px-3"
            >
              <Calendar className="w-3.5 h-3.5" />
              <span className="text-xs hidden sm:inline ml-1">Day</span>
            </Button>
            <Button
              variant={viewMode === "week" ? "secondary" : "ghost"}
              size="sm"
              onClick={() => setViewMode("week")}
              className="rounded-none border-0 h-8 px-2 sm:px-3"
            >
              <LayoutGrid className="w-3.5 h-3.5" />
              <span className="text-xs hidden sm:inline ml-1">Week</span>
            </Button>
          </div>

          <ScheduleManager schedules={schedules} onToggle={toggleSchedule} />
          
          <GoogleCalendarConnect onSync={syncGoogle} isSyncing={isSyncing} />

          <PlanMyDayButton 
            onClick={handlePlanMyDay} 
            isLoading={isOptimizing}
          />

          <Button size="sm" className="gap-1 h-8 px-2 sm:px-3" onClick={handleAddEvent}>
            <Plus className="w-4 h-4" />
            <span className="hidden sm:inline">Add Event</span>
          </Button>

          <Button 
            variant="ghost" 
            size="icon" 
            onClick={logout}
            className="h-8 w-8"
            title="Sign out"
          >
            <LogOut className="w-4 h-4" />
          </Button>
        </div>
      </header>
        
      {/* Calendar Grid */}
      <div className="flex-1 flex overflow-hidden">
        {/* Time Column */}
        <div className="w-12 sm:w-16 flex-shrink-0 bg-muted/30">
          <div className="h-12 sm:h-16 border-b border-r border-border flex-shrink-0 sticky top-0 z-20 bg-muted/30" />
          <div 
            className="overflow-hidden"
            style={{ height: 'calc(100% - 48px)' }}
          >
            <div 
              ref={scrollContainerRef}
              data-scroll-container
              className="h-full overflow-y-auto"
              style={{ scrollbarWidth: 'none' }}
            >
              {HOURS.map((hour) => (
                <div
                  key={hour}
                  className="border-b border-r border-border/40 pr-1 sm:pr-2 flex items-start justify-end"
                  style={{ height: `${HOUR_HEIGHT}px` }}
                >
                  <span className="text-[9px] sm:text-[11px] text-muted-foreground -mt-2 font-medium">
                    {formatTime(hour)}
                  </span>
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* Days Grid */}
        <div 
          ref={gridContainerRef}
          className="flex-1 flex overflow-y-auto overflow-x-auto"
          style={{ scrollbarWidth: 'none' }}
          onScroll={(e) => {
            if (scrollContainerRef.current) {
              scrollContainerRef.current.scrollTop = e.currentTarget.scrollTop;
            }
          }}
        >
          {viewMode === "week" ? (
            weekDates.map((date, i) => renderDayColumn(i, date))
          ) : (
            renderDayColumn(selectedDayIndex, weekDates[selectedDayIndex], true)
          )}
        </div>
      </div>

      {/* Event Edit Modal */}
      <EventEditModal
        event={selectedEvent}
        isOpen={isModalOpen}
        onClose={() => {
          setIsModalOpen(false);
          setSelectedEvent(null);
        }}
        onSave={handleSaveEvent}
        onDelete={handleDeleteEvent}
        isNewEvent={isNewEvent}
        schedules={schedules}
        onRecalculateAfter={handleRecalculateAfter}
      />

      {/* Schedule Options Modal */}
      <ScheduleOptionsModal
        isOpen={isOptionsModalOpen}
        onClose={() => {
          setIsOptionsModalOpen(false);
          clearOptions();
        }}
        options={scheduleOptions}
        onApply={handleApplySchedule}
        isApplying={isApplyingSchedule}
        mode={optionsMode}
      />
    </div>
  );
});

WeekCalendar.displayName = "WeekCalendar";
