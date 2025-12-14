import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Calendar, RefreshCw, Loader2 } from "lucide-react";
import { useAuth } from "@/contexts/AuthContext";
import { getGoogleAuthUrl } from "@/lib/google-calendar";
import { toast } from "sonner";

interface GoogleCalendarConnectProps {
  onSync?: () => Promise<void>;
  isSyncing?: boolean;
}

export function GoogleCalendarConnect({ onSync, isSyncing: externalSyncing }: GoogleCalendarConnectProps) {
  const [isConnecting, setIsConnecting] = useState(false);
  const [internalSyncing, setInternalSyncing] = useState(false);
  const { user } = useAuth();

  const isSyncing = externalSyncing ?? internalSyncing;

  const handleConnect = async () => {
    setIsConnecting(true);
    try {
      const authUrl = await getGoogleAuthUrl();
      window.location.href = authUrl;
    } catch (error) {
      console.error('Connect error:', error);
      toast.error(error instanceof Error ? error.message : "Failed to start connection");
      setIsConnecting(false);
    }
  };

  const handleSync = async () => {
    if (onSync) {
      await onSync();
    }
  };

  const isConnected = user?.google_calendar_connected;

  if (isConnected) {
    return (
      <Button
        variant="outline"
        size="sm"
        onClick={handleSync}
        disabled={isSyncing}
        className="gap-1.5"
      >
        {isSyncing ? (
          <Loader2 className="w-3.5 h-3.5 animate-spin" />
        ) : (
          <RefreshCw className="w-3.5 h-3.5" />
        )}
        <span className="hidden sm:inline">Sync</span>
      </Button>
    );
  }

  return (
    <Button
      variant="outline"
      size="sm"
      onClick={handleConnect}
      disabled={isConnecting}
      className="gap-1.5"
    >
      {isConnecting ? (
        <Loader2 className="w-3.5 h-3.5 animate-spin" />
      ) : (
        <Calendar className="w-3.5 h-3.5" />
      )}
      <span className="hidden sm:inline">Connect Calendar</span>
    </Button>
  );
}
