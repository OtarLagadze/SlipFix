import { useState, useEffect } from "react";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { CalendarEvent, Schedule, EventColor } from "@/hooks/useCalendarEvents";
import { Trash2, Circle, RotateCcw } from "lucide-react";
import { cn } from "@/lib/utils";

interface EventEditModalProps {
  event: CalendarEvent | null;
  isOpen: boolean;
  onClose: () => void;
  onSave: (event: CalendarEvent) => void;
  onDelete: (eventId: string) => void;
  isNewEvent?: boolean;
  schedules: Schedule[];
  onRecalculateAfter?: (event: CalendarEvent) => void;
}

const HOURS = Array.from({ length: 24 }, (_, i) => i); // Full 24 hours
const MINUTES = [0, 15, 30, 45];
const DURATIONS = [15, 30, 45, 60, 90, 120, 180, 240];
const DAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];

const EVENT_COLORS: { value: EventColor; label: string; className: string }[] = [
  { value: "default", label: "Default", className: "bg-primary" },
  { value: "red", label: "Red", className: "bg-event-red" },
  { value: "orange", label: "Orange", className: "bg-event-orange" },
  { value: "yellow", label: "Yellow", className: "bg-event-yellow" },
  { value: "green", label: "Green", className: "bg-event-green" },
  { value: "blue", label: "Blue", className: "bg-event-blue" },
  { value: "purple", label: "Purple", className: "bg-event-purple" },
  { value: "pink", label: "Pink", className: "bg-event-pink" },
];

export function EventEditModal({
  event,
  isOpen,
  onClose,
  onSave,
  onDelete,
  isNewEvent = false,
  schedules,
  onRecalculateAfter,
}: EventEditModalProps) {
  const [title, setTitle] = useState("");
  const [startHour, setStartHour] = useState(9);
  const [startMinute, setStartMinute] = useState(0);
  const [durationMinutes, setDurationMinutes] = useState(60);
  const [type, setType] = useState<"fixed" | "flexible">("flexible");
  const [dayIndex, setDayIndex] = useState(1);
  const [location, setLocation] = useState("");
  const [color, setColor] = useState<EventColor>("default");
  const [description, setDescription] = useState("");
  const [selectedScheduleId, setSelectedScheduleId] = useState<string>("local");
  const [priority, setPriority] = useState(3);

  // Get available schedules for new events (only enabled ones or the event's current schedule)
  const availableSchedules = schedules.filter(s => s.enabled || s.id === event?.source);
  const googleSchedule = schedules.find(s => s.source === "google");
  const hasGoogleConnected = !!googleSchedule;

  useEffect(() => {
    if (event) {
      setTitle(event.title);
      setStartHour(event.startHour);
      setStartMinute(event.startMinute);
      setDurationMinutes(event.durationMinutes);
      setType(event.type);
      setDayIndex(event.dayIndex);
      setLocation(event.location || "");
      setColor(event.color || "default");
      setDescription(event.description || "");
      setSelectedScheduleId(event.source === "google" ? "google" : "local");
      setPriority(event.priority ?? 3);
    } else {
      // Default to local for new events
      setSelectedScheduleId("local");
      setPriority(3);
    }
  }, [event]);

  const handleSave = () => {
    if (!event || !title.trim()) return;
    
    // Create new date based on dayIndex
    const newDate = new Date(event.date);
    const currentDay = newDate.getDay();
    const diff = dayIndex - currentDay;
    newDate.setDate(newDate.getDate() + diff);
    newDate.setHours(startHour, startMinute, 0, 0);
    
    // Determine source based on selected schedule
    const source = selectedScheduleId === "google" ? "google" : "local";
    
    onSave({
      ...event,
      title: title.trim(),
      startHour,
      startMinute,
      durationMinutes,
      type,
      dayIndex,
      date: newDate,
      location: location.trim() || undefined,
      color,
      description: description.trim() || undefined,
      source,
      priority,
    });
    onClose();
  };

  const handleDelete = () => {
    if (!event) return;
    onDelete(event.id);
    onClose();
  };

  const formatTime = (hour: number, minute: number) => {
    const period = hour >= 12 ? "PM" : "AM";
    const displayHour = hour > 12 ? hour - 12 : hour === 0 ? 12 : hour;
    return `${displayHour}:${minute.toString().padStart(2, "0")} ${period}`;
  };

  const formatDuration = (minutes: number) => {
    if (minutes < 60) return `${minutes} min`;
    const hours = Math.floor(minutes / 60);
    const mins = minutes % 60;
    return mins > 0 ? `${hours}h ${mins}m` : `${hours} hour${hours > 1 ? "s" : ""}`;
  };

  const isGoogleEvent = event?.source === "google";

  return (
    <Dialog open={isOpen} onOpenChange={onClose}>
      <DialogContent className="sm:max-w-[450px] max-h-[80vh] animate-scale-in flex flex-col overflow-hidden p-0">
        <DialogHeader className="flex-shrink-0 p-6 pb-0">
          <DialogTitle className="font-serif text-xl">
            {isNewEvent ? "Create Event" : "Edit Event"}
            {isGoogleEvent && (
              <span className="ml-2 text-xs font-normal text-schedule-google bg-schedule-google/10 px-2 py-0.5 rounded">
                Google Calendar
              </span>
            )}
          </DialogTitle>
        </DialogHeader>

        <div className="grid gap-4 overflow-y-auto flex-1 px-6 py-4">
          <div className="grid gap-2">
            <Label htmlFor="title">Title</Label>
            <Input
              id="title"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Event title"
              className="transition-all focus:ring-2 focus:ring-primary/20"
            />
          </div>

          {/* Color picker */}
          <div className="grid gap-2">
            <Label>Color</Label>
            <div className="flex gap-2 flex-wrap">
              {EVENT_COLORS.map((c) => (
                <button
                  key={c.value}
                  type="button"
                  onClick={() => setColor(c.value)}
                  className={cn(
                    "w-7 h-7 rounded-full transition-all flex items-center justify-center",
                    c.className,
                    color === c.value 
                      ? "ring-2 ring-offset-2 ring-foreground scale-110" 
                      : "hover:scale-105"
                  )}
                  title={c.label}
                >
                  {color === c.value && (
                    <Circle className="w-3 h-3 fill-current text-primary-foreground" />
                  )}
                </button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div className="grid gap-2">
              <Label>Day</Label>
              <Select value={dayIndex.toString()} onValueChange={(v) => setDayIndex(parseInt(v))}>
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {DAYS.map((day, i) => (
                    <SelectItem key={i} value={i.toString()}>
                      {day}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="grid gap-2">
              <Label>Schedule</Label>
              <Select 
                value={selectedScheduleId} 
                onValueChange={setSelectedScheduleId}
                disabled={!isNewEvent && isGoogleEvent}
              >
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="local">My Schedule</SelectItem>
                  {hasGoogleConnected && (
                    <SelectItem value="google">Google Calendar</SelectItem>
                  )}
                </SelectContent>
              </Select>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div className="grid gap-2">
              <Label>Type</Label>
              <Select value={type} onValueChange={(v: "fixed" | "flexible") => setType(v)}>
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="fixed">Fixed</SelectItem>
                  <SelectItem value="flexible">Flexible</SelectItem>
                </SelectContent>
              </Select>
            </div>

            <div className="grid gap-2">
              <Label>Priority</Label>
              <Select value={priority.toString()} onValueChange={(v) => setPriority(parseInt(v))}>
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="1">1 - Highest</SelectItem>
                  <SelectItem value="2">2 - High</SelectItem>
                  <SelectItem value="3">3 - Medium</SelectItem>
                  <SelectItem value="4">4 - Low</SelectItem>
                  <SelectItem value="5">5 - Lowest</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div className="grid gap-2">
              <Label>Start Time</Label>
              <Select 
                value={`${startHour}:${startMinute}`} 
                onValueChange={(v) => {
                  const [h, m] = v.split(":").map(Number);
                  setStartHour(h);
                  setStartMinute(m);
                }}
              >
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent className="max-h-[200px]">
                  {HOURS.map((hour) =>
                    MINUTES.map((minute) => (
                      <SelectItem key={`${hour}:${minute}`} value={`${hour}:${minute}`}>
                        {formatTime(hour, minute)}
                      </SelectItem>
                    ))
                  )}
                </SelectContent>
              </Select>
            </div>

            <div className="grid gap-2">
              <Label>Duration</Label>
              <Select 
                value={durationMinutes.toString()} 
                onValueChange={(v) => setDurationMinutes(parseInt(v))}
              >
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {DURATIONS.map((d) => (
                    <SelectItem key={d} value={d.toString()}>
                      {formatDuration(d)}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>

          <div className="grid gap-2">
            <Label htmlFor="location">Location (optional)</Label>
            <Input
              id="location"
              value={location}
              onChange={(e) => setLocation(e.target.value)}
              placeholder="Add location"
              className="transition-all focus:ring-2 focus:ring-primary/20"
            />
          </div>

          <div className="grid gap-2">
            <Label htmlFor="description">Description (optional)</Label>
            <Input
              id="description"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Add description"
              className="transition-all focus:ring-2 focus:ring-primary/20"
            />
          </div>

          {isGoogleEvent && (
            <p className="text-xs text-muted-foreground bg-muted/50 rounded-md p-2">
              Changes will be synced to Google Calendar
            </p>
          )}
        </div>

        <DialogFooter className="flex-shrink-0 flex flex-col sm:flex-row gap-2 sm:justify-between border-t p-6 pt-4">
          <div className="flex gap-2 flex-wrap">
            {!isNewEvent && (
              <Button
                variant="ghost"
                size="sm"
                onClick={handleDelete}
                className="text-destructive hover:text-destructive hover:bg-destructive/10"
              >
                <Trash2 className="w-4 h-4 mr-1.5" />
                Delete
              </Button>
            )}
            {!isNewEvent && onRecalculateAfter && event && (
              <Button
                variant="outline"
                size="sm"
                onClick={() => onRecalculateAfter(event)}
                className="gap-1.5"
              >
                <RotateCcw className="w-4 h-4" />
                Recalc
              </Button>
            )}
          </div>
          <div className="flex gap-2">
            <Button variant="outline" size="sm" onClick={onClose}>
              Cancel
            </Button>
            <Button size="sm" onClick={handleSave} disabled={!title.trim()}>
              {isNewEvent ? "Create" : "Save"}
            </Button>
          </div>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
