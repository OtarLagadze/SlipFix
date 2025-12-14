-- Add INSERT, UPDATE, DELETE RLS policies for events table
CREATE POLICY "Users can insert own events" 
ON public.events 
FOR INSERT 
WITH CHECK (user_id = (current_setting('app.current_user_id'::text, true))::uuid);

CREATE POLICY "Users can update own events" 
ON public.events 
FOR UPDATE 
USING (user_id = (current_setting('app.current_user_id'::text, true))::uuid);

CREATE POLICY "Users can delete own events" 
ON public.events 
FOR DELETE 
USING (user_id = (current_setting('app.current_user_id'::text, true))::uuid);