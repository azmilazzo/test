ALTER TABLE public.roster_entries
ADD COLUMN remarks text;

ALTER TABLE public.roster_entries
ADD CONSTRAINT roster_entries_remarks_length
CHECK (remarks IS NULL OR char_length(remarks) <= 500);

COMMENT ON COLUMN public.roster_entries.remarks IS 'Required attendance explanation when status is others; maximum 500 characters.';