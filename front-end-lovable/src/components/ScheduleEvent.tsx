import { cn } from "@/lib/utils";
import { Clock, MapPin } from "lucide-react";

export interface ScheduleEventData {
  id: string;
  title: string;
  startTime: string;
  endTime: string;
  type: "fixed" | "flexible";
  location?: string;
}

interface ScheduleEventProps {
  event: ScheduleEventData;
}

export function ScheduleEvent({ event }: ScheduleEventProps) {
  return (
    <div
      className={cn(
        "group rounded-lg p-3 border-l-3 transition-all hover:shadow-soft cursor-pointer",
        event.type === "fixed"
          ? "bg-schedule-fixed/10 border-l-schedule-fixed"
          : "bg-schedule-flexible/10 border-l-schedule-flexible"
      )}
    >
      <h4 className="font-medium text-sm text-foreground leading-tight">
        {event.title}
      </h4>
      
      <div className="flex items-center gap-3 mt-2 text-xs text-muted-foreground">
        <div className="flex items-center gap-1">
          <Clock className="w-3 h-3" />
          <span>{event.startTime} - {event.endTime}</span>
        </div>
        
        {event.location && (
          <div className="flex items-center gap-1">
            <MapPin className="w-3 h-3" />
            <span>{event.location}</span>
          </div>
        )}
      </div>
      
      <div className="mt-2">
        <span
          className={cn(
            "inline-block px-2 py-0.5 rounded-full text-[10px] font-medium uppercase tracking-wide",
            event.type === "fixed"
              ? "bg-schedule-fixed/20 text-schedule-fixed"
              : "bg-schedule-flexible/20 text-schedule-flexible"
          )}
        >
          {event.type}
        </span>
      </div>
    </div>
  );
}
