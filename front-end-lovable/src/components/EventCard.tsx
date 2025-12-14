import { CalendarEvent, EventColor } from "@/hooks/useCalendarEvents";
import { cn } from "@/lib/utils";
import { MapPin, GripVertical } from "lucide-react";

interface EventCardProps {
  event: CalendarEvent;
  style: React.CSSProperties;
  onClick: () => void;
  onDragStart?: (e: React.DragEvent) => void;
  isDragging?: boolean;
}

const formatTime = (hour: number, minute: number) => {
  const period = hour >= 12 ? "PM" : "AM";
  const displayHour = hour > 12 ? hour - 12 : hour === 0 ? 12 : hour;
  return `${displayHour}:${minute.toString().padStart(2, "0")} ${period}`;
};

const getColorClasses = (color: EventColor, isGoogle: boolean) => {
  if (isGoogle && color === "default") {
    return "bg-schedule-google text-primary-foreground border-l-schedule-google";
  }
  
  switch (color) {
    case "red":
      return "bg-event-red text-primary-foreground border-l-event-red";
    case "orange":
      return "bg-event-orange text-primary-foreground border-l-event-orange";
    case "yellow":
      return "bg-event-yellow text-foreground border-l-event-yellow";
    case "green":
      return "bg-event-green text-primary-foreground border-l-event-green";
    case "blue":
      return "bg-event-blue text-primary-foreground border-l-event-blue";
    case "purple":
      return "bg-event-purple text-primary-foreground border-l-event-purple";
    case "pink":
      return "bg-event-pink text-primary-foreground border-l-event-pink";
    default:
      return "bg-primary text-primary-foreground border-l-primary";
  }
};

export function EventCard({
  event,
  style,
  onClick,
  onDragStart,
  isDragging,
}: EventCardProps) {
  const isSmall = event.durationMinutes <= 30;
  const isGoogle = event.source === "google";

  return (
    <div
      draggable
      onDragStart={onDragStart}
      className={cn(
        "absolute rounded-md border-l-4 px-2 cursor-grab select-none overflow-hidden pointer-events-auto",
        "transition-all duration-150 ease-out",
        "hover:shadow-lg hover:scale-[1.02] hover:z-30",
        "active:cursor-grabbing active:scale-100",
        "group",
        getColorClasses(event.color, isGoogle),
        isDragging && "opacity-50 scale-95"
      )}
      style={style}
      onClick={(e) => {
        e.stopPropagation();
        onClick();
      }}
    >
      {/* Drag handle indicator */}
      <div className="absolute top-1 right-1 opacity-0 group-hover:opacity-60 transition-opacity">
        <GripVertical className="w-3 h-3" />
      </div>

      {/* Content */}
      <div className={cn(
        "relative",
        isSmall ? "py-0.5" : "py-1.5"
      )}>
        <div className="flex items-start gap-1">
          <div className="flex-1 min-w-0">
            <h4 className={cn(
              "font-medium leading-tight truncate",
              isSmall ? "text-[10px]" : "text-xs"
            )}>
              {event.title || "Untitled"}
            </h4>
            {!isSmall && (
              <div className="flex items-center gap-1.5 mt-0.5 text-[10px] opacity-90">
                <span>{formatTime(event.startHour, event.startMinute)}</span>
                {event.location && (
                  <>
                    <span>•</span>
                    <div className="flex items-center gap-0.5 truncate">
                      <MapPin className="w-2.5 h-2.5 flex-shrink-0" />
                      <span className="truncate">{event.location}</span>
                    </div>
                  </>
                )}
              </div>
            )}
          </div>
        </div>
      </div>
      
      {/* Google indicator */}
      {isGoogle && (
        <div className="absolute bottom-1 right-1 w-2 h-2 rounded-full bg-primary-foreground/30" title="Google Calendar" />
      )}
    </div>
  );
}
