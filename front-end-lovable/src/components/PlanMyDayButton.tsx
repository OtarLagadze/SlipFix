import { Button } from "@/components/ui/button";
import { Wand2, Loader2 } from "lucide-react";

interface PlanMyDayButtonProps {
  onClick: () => void;
  isLoading?: boolean;
  disabled?: boolean;
}

export function PlanMyDayButton({ onClick, isLoading, disabled }: PlanMyDayButtonProps) {
  return (
    <Button
      variant="outline"
      size="sm"
      onClick={onClick}
      disabled={disabled || isLoading}
      className="gap-1.5 h-8 px-3 bg-gradient-to-r from-primary/10 to-accent/10 border-primary/20 hover:border-primary/40 hover:from-primary/20 hover:to-accent/20"
    >
      {isLoading ? (
        <Loader2 className="w-4 h-4 animate-spin" />
      ) : (
        <Wand2 className="w-4 h-4" />
      )}
      <span className="hidden sm:inline">Plan My Day</span>
    </Button>
  );
}
