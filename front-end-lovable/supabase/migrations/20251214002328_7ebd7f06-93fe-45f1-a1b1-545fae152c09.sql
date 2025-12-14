-- Add color column to events table
ALTER TABLE public.events ADD COLUMN IF NOT EXISTS color text DEFAULT NULL;