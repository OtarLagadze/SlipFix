import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import { Layers } from "lucide-react";
import { Schedule } from "@/hooks/useCalendarEvents";

interface ScheduleManagerProps {
  schedules: Schedule[];
  onToggle: (scheduleId: string) => void;
}

export function ScheduleManager({ schedules, onToggle }: ScheduleManagerProps) {
  return (
    <Popover>
      <PopoverTrigger asChild>
        <Button variant="outline" size="sm" className="gap-1.5 h-8">
          <Layers className="w-3.5 h-3.5" />
          <span className="text-xs">Schedules</span>
        </Button>
      </PopoverTrigger>
      <PopoverContent className="w-56 p-2" align="end">
        <div className="space-y-1">
          <p className="text-xs font-medium text-muted-foreground px-2 py-1">
            Visible Schedules
          </p>
          {schedules.map((schedule) => (
            <div
              key={schedule.id}
              className="flex items-center gap-2 px-2 py-1.5 rounded-md hover:bg-muted/50 cursor-pointer"
              onClick={() => onToggle(schedule.id)}
            >
              <Checkbox
                checked={schedule.enabled}
                onCheckedChange={() => onToggle(schedule.id)}
                className="pointer-events-none"
              />
              <div
                className="w-3 h-3 rounded-full flex-shrink-0"
                style={{ backgroundColor: schedule.color }}
              />
              <span className="text-sm flex-1">{schedule.name}</span>
            </div>
          ))}
          {schedules.length === 0 && (
            <p className="text-xs text-muted-foreground px-2 py-2">
              No schedules yet
            </p>
          )}
        </div>
      </PopoverContent>
    </Popover>
  );
}
