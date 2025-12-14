import { Calendar, ChevronLeft, ChevronRight } from "lucide-react";
import { useState } from "react";
import { ScheduleEvent, ScheduleEventData } from "./ScheduleEvent";
import { Button } from "./ui/button";

const DAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

const SAMPLE_EVENTS: ScheduleEventData[] = [
  {
    id: "1",
    title: "Team Standup",
    startTime: "9:00 AM",
    endTime: "9:30 AM",
    type: "fixed",
    location: "Zoom",
  },
  {
    id: "2",
    title: "Deep Work: Project Alpha",
    startTime: "10:00 AM",
    endTime: "12:00 PM",
    type: "flexible",
  },
  {
    id: "3",
    title: "Lunch Break",
    startTime: "12:30 PM",
    endTime: "1:30 PM",
    type: "flexible",
  },
  {
    id: "4",
    title: "Client Call",
    startTime: "2:00 PM",
    endTime: "3:00 PM",
    type: "fixed",
    location: "Google Meet",
  },
  {
    id: "5",
    title: "Review & Planning",
    startTime: "4:00 PM",
    endTime: "5:00 PM",
    type: "flexible",
  },
];

export function ScheduleSidebar() {
  const [currentDate, setCurrentDate] = useState(new Date());

  const goToPreviousDay = () => {
    setCurrentDate((prev) => {
      const newDate = new Date(prev);
      newDate.setDate(newDate.getDate() - 1);
      return newDate;
    });
  };

  const goToNextDay = () => {
    setCurrentDate((prev) => {
      const newDate = new Date(prev);
      newDate.setDate(newDate.getDate() + 1);
      return newDate;
    });
  };

  const formatDate = (date: Date) => {
    const today = new Date();
    const tomorrow = new Date(today);
    tomorrow.setDate(tomorrow.getDate() + 1);

    if (date.toDateString() === today.toDateString()) {
      return "Today";
    } else if (date.toDateString() === tomorrow.toDateString()) {
      return "Tomorrow";
    }
    return date.toLocaleDateString("en-US", { month: "short", day: "numeric" });
  };

  return (
    <aside className="h-full flex flex-col bg-sidebar border-l border-sidebar-border">
      {/* Header */}
      <div className="p-4 border-b border-sidebar-border">
        <div className="flex items-center justify-between mb-4">
          <div className="flex items-center gap-2">
            <Calendar className="w-5 h-5 text-primary" />
            <h2 className="font-serif text-xl font-medium">Schedule</h2>
          </div>
        </div>

        {/* Day Navigation */}
        <div className="flex items-center justify-between">
          <Button
            variant="ghost"
            size="icon"
            onClick={goToPreviousDay}
            className="h-8 w-8 rounded-lg"
          >
            <ChevronLeft className="w-4 h-4" />
          </Button>

          <div className="text-center">
            <p className="font-medium text-foreground">{formatDate(currentDate)}</p>
            <p className="text-xs text-muted-foreground">
              {DAYS[currentDate.getDay()]}, {currentDate.toLocaleDateString("en-US", { month: "long", year: "numeric" })}
            </p>
          </div>

          <Button
            variant="ghost"
            size="icon"
            onClick={goToNextDay}
            className="h-8 w-8 rounded-lg"
          >
            <ChevronRight className="w-4 h-4" />
          </Button>
        </div>
      </div>

      {/* Events List */}
      <div className="flex-1 overflow-y-auto p-4">
        <div className="space-y-3">
          {SAMPLE_EVENTS.map((event) => (
            <ScheduleEvent key={event.id} event={event} />
          ))}
        </div>
      </div>

      {/* Footer Stats */}
      <div className="p-4 border-t border-sidebar-border bg-sidebar-accent/50">
        <div className="grid grid-cols-2 gap-3 text-center">
          <div>
            <p className="text-2xl font-serif font-medium text-primary">5</p>
            <p className="text-[10px] uppercase tracking-wider text-muted-foreground">Events</p>
          </div>
          <div>
            <p className="text-2xl font-serif font-medium text-accent">3h</p>
            <p className="text-[10px] uppercase tracking-wider text-muted-foreground">Free Time</p>
          </div>
        </div>
      </div>
    </aside>
  );
}
