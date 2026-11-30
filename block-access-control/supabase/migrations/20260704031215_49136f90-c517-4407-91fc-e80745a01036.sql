ALTER TABLE public.roster_entries ADD COLUMN IF NOT EXISTS is_ot boolean NOT NULL DEFAULT false;

-- Migrate existing 'ot' status rows to present + is_ot flag
UPDATE public.roster_entries SET is_ot = true WHERE status = 'ot';
UPDATE public.roster_entries SET status = 'present' WHERE status = 'ot';