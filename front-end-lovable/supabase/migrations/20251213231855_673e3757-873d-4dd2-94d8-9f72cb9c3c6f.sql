-- Create users table (custom auth, not using Supabase Auth)
CREATE TABLE public.users (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  email TEXT UNIQUE NOT NULL,
  password_hash TEXT NOT NULL,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT now() NOT NULL,
  -- Google Calendar fields (for future use)
  google_access_token TEXT,
  google_refresh_token TEXT,
  google_token_expiry TIMESTAMP WITH TIME ZONE,
  google_calendar_connected BOOLEAN DEFAULT false NOT NULL,
  last_calendar_sync TIMESTAMP WITH TIME ZONE
);

-- Create sessions table
CREATE TABLE public.sessions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  session_token TEXT UNIQUE NOT NULL,
  user_id UUID REFERENCES public.users(id) ON DELETE CASCADE NOT NULL,
  expires_at TIMESTAMP WITH TIME ZONE NOT NULL,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT now() NOT NULL
);

-- Create indexes for performance
CREATE INDEX idx_sessions_token ON public.sessions(session_token);
CREATE INDEX idx_sessions_user_id ON public.sessions(user_id);
CREATE INDEX idx_sessions_expires_at ON public.sessions(expires_at);
CREATE INDEX idx_users_email ON public.users(email);

-- Enable RLS
ALTER TABLE public.users ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.sessions ENABLE ROW LEVEL SECURITY;

-- RLS policies for users (accessed via service role in edge functions)
CREATE POLICY "Users can read own data" ON public.users
  FOR SELECT USING (id = (current_setting('app.current_user_id', true))::uuid);

CREATE POLICY "Service role full access to users" ON public.users
  FOR ALL USING (current_setting('role', true) = 'service_role');

-- RLS policies for sessions (accessed via service role in edge functions)
CREATE POLICY "Service role full access to sessions" ON public.sessions
  FOR ALL USING (current_setting('role', true) = 'service_role');