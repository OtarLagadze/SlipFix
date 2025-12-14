import { useEffect, useState } from "react";
import { useSearchParams, useNavigate } from "react-router-dom";
import { exchangeGoogleCode } from "@/lib/google-calendar";
import { useAuth } from "@/contexts/AuthContext";
import { toast } from "sonner";
import { Loader2 } from "lucide-react";

export default function GoogleCallback() {
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const { refreshSession } = useAuth();
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const code = searchParams.get('code');
    const errorParam = searchParams.get('error');

    if (errorParam) {
      setError("Google authorization was cancelled or failed");
      setTimeout(() => navigate('/'), 3000);
      return;
    }

    if (code) {
      handleCallback(code);
    } else {
      setError("No authorization code received");
      setTimeout(() => navigate('/'), 3000);
    }
  }, [searchParams]);

  const handleCallback = async (code: string) => {
    try {
      await exchangeGoogleCode(code);
      await refreshSession();
      toast.success("Google Calendar connected successfully!");
      navigate('/');
    } catch (err) {
      console.error('OAuth callback error:', err);
      setError(err instanceof Error ? err.message : "Failed to connect Google Calendar");
      toast.error(err instanceof Error ? err.message : "Failed to connect Google Calendar");
      setTimeout(() => navigate('/'), 3000);
    }
  };

  return (
    <div className="min-h-screen flex items-center justify-center bg-background">
      <div className="text-center space-y-4">
        {error ? (
          <>
            <p className="text-destructive">{error}</p>
            <p className="text-muted-foreground text-sm">Redirecting...</p>
          </>
        ) : (
          <>
            <Loader2 className="w-8 h-8 animate-spin mx-auto text-primary" />
            <p className="text-muted-foreground">Connecting Google Calendar...</p>
          </>
        )}
      </div>
    </div>
  );
}
