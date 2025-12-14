import { useState } from "react";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";

import { ScheduleOptionPreview, PreviewEvent } from "@/hooks/useScheduleOptimizer";
import { cn } from "@/lib/utils";
import { Check, Clock, AlertTriangle, Sparkles, ArrowRight } from "lucide-react";

interface ScheduleOptionsModalProps {
  isOpen: boolean;
  onClose: () => void;
  options: ScheduleOptionPreview[] | null;
  onApply: (events: PreviewEvent[]) => void;
  isApplying?: boolean;
  mode: "plan" | "recalculate";
}

const OPTION_ICONS: Record<string, React.ReactNode> = {
  "Balanced": <Sparkles className="w-4 h-4" />,
  "Priority First": <ArrowRight className="w-4 h-4" />,
  "Least Disruption": <Clock className="w-4 h-4" />,
};

const OPTION_DESCRIPTIONS: Record<string, string> = {
  "Balanced": "Optimizes for a mix of priorities and time efficiency",
  "Priority First": "Schedules high-priority tasks at optimal times",
  "Least Disruption": "Minimizes changes to your current schedule",
};

export function ScheduleOptionsModal({
  isOpen,
  onClose,
  options,
  onApply,
  isApplying = false,
  mode,
}: ScheduleOptionsModalProps) {
  const [selectedIndex, setSelectedIndex] = useState<number | null>(null);

  const formatTime = (hour: number, minute: number) => {
    const period = hour >= 12 ? "PM" : "AM";
    const displayHour = hour > 12 ? hour - 12 : hour === 0 ? 12 : hour;
    return `${displayHour}:${minute.toString().padStart(2, "0")} ${period}`;
  };

  const formatDuration = (minutes: number) => {
    if (minutes < 60) return `${minutes}m`;
    const hours = Math.floor(minutes / 60);
    const mins = minutes % 60;
    return mins > 0 ? `${hours}h ${mins}m` : `${hours}h`;
  };

  const handleApply = () => {
    if (selectedIndex !== null && options) {
      onApply(options[selectedIndex].events);
    }
  };

  const handleClose = () => {
    setSelectedIndex(null);
    onClose();
  };

  if (!options) return null;

  return (
    <Dialog open={isOpen} onOpenChange={handleClose}>
      <DialogContent className="sm:max-w-[700px] max-h-[85vh] flex flex-col overflow-hidden">
        <DialogHeader className="flex-shrink-0">
          <DialogTitle className="font-serif text-xl flex items-center gap-2">
            <Sparkles className="w-5 h-5 text-primary" />
            {mode === "plan" ? "Plan Your Day" : "Recovery Options"}
          </DialogTitle>
          <DialogDescription>
            {mode === "plan" 
              ? "Choose a scheduling strategy that works best for you"
              : "Select how to recover your remaining schedule"
            }
          </DialogDescription>
        </DialogHeader>

        <div className="flex-1 overflow-y-auto -mx-6 px-6 min-h-0">
          <div className="grid gap-4 py-4">
            {options.map((option, index) => (
              <div
                key={option.label}
                className={cn(
                  "border rounded-lg p-4 cursor-pointer transition-all",
                  selectedIndex === index
                    ? "border-primary bg-primary/5 ring-2 ring-primary/20"
                    : "border-border hover:border-primary/50 hover:bg-muted/50"
                )}
                onClick={() => setSelectedIndex(index)}
              >
                <div className="flex items-start justify-between mb-3">
                  <div className="flex items-center gap-2">
                    <div className={cn(
                      "p-2 rounded-full",
                      selectedIndex === index ? "bg-primary text-primary-foreground" : "bg-muted"
                    )}>
                      {OPTION_ICONS[option.label] || <Sparkles className="w-4 h-4" />}
                    </div>
                    <div>
                      <h3 className="font-medium">{option.label}</h3>
                      <p className="text-xs text-muted-foreground">
                        {OPTION_DESCRIPTIONS[option.label] || "Optimized schedule"}
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    {option.changedCount > 0 && (
                      <Badge variant="outline" className="text-xs">
                        <AlertTriangle className="w-3 h-3 mr-1" />
                        {option.changedCount} changed
                      </Badge>
                    )}
                    {selectedIndex === index && (
                      <div className="w-5 h-5 rounded-full bg-primary flex items-center justify-center">
                        <Check className="w-3 h-3 text-primary-foreground" />
                      </div>
                    )}
                  </div>
                </div>

                {/* Event Preview Timeline */}
                <div className="space-y-1.5 mt-3">
                  {option.events.slice(0, 5).map((event) => (
                    <div
                      key={event.id}
                      className={cn(
                        "flex items-center gap-3 p-2 rounded text-sm",
                        event.isChanged 
                          ? "bg-amber-500/10 border border-amber-500/20" 
                          : "bg-muted/50"
                      )}
                    >
                      <span className="text-muted-foreground text-xs w-20 flex-shrink-0">
                        {formatTime(event.startHour, event.startMinute)}
                      </span>
                      <span className="font-medium truncate flex-1">{event.title}</span>
                      <span className="text-xs text-muted-foreground flex items-center gap-1">
                        {event.isChanged && event.originalDuration && (
                          <span className="line-through text-amber-600">
                            {formatDuration(event.originalDuration)}
                          </span>
                        )}
                        <span className={cn(event.isChanged && "text-amber-600 font-medium")}>
                          {formatDuration(event.durationMinutes)}
                        </span>
                      </span>
                    </div>
                  ))}
                  {option.events.length > 5 && (
                    <p className="text-xs text-muted-foreground text-center py-1">
                      +{option.events.length - 5} more events
                    </p>
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>

        <div className="flex justify-between items-center pt-4 border-t flex-shrink-0">
          <p className="text-xs text-muted-foreground">
            Applying will update your calendar and sync to Google
          </p>
          <div className="flex gap-2">
            <Button variant="outline" onClick={handleClose}>
              Cancel
            </Button>
            <Button 
              onClick={handleApply} 
              disabled={selectedIndex === null || isApplying}
            >
              {isApplying ? "Applying..." : "Apply Schedule"}
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
