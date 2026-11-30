
CREATE TABLE public.requests (
  id uuid NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  requestor_name text NOT NULL,
  company text NOT NULL,
  contact text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.requests TO anon, authenticated;
GRANT ALL ON public.requests TO service_role;
ALTER TABLE public.requests ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Public full access requests" ON public.requests FOR ALL USING (true) WITH CHECK (true);

CREATE TABLE public.request_blocks (
  id uuid NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  request_id uuid NOT NULL REFERENCES public.requests(id) ON DELETE CASCADE,
  block_label text NOT NULL,
  reason text NOT NULL,
  status text NOT NULL DEFAULT 'Pending',
  unlocked_by text,
  unlocked_at timestamptz,
  checked_in_at timestamptz,
  checked_out_at timestamptz,
  locked_by text,
  locked_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.request_blocks TO anon, authenticated;
GRANT ALL ON public.request_blocks TO service_role;
ALTER TABLE public.request_blocks ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Public full access request_blocks" ON public.request_blocks FOR ALL USING (true) WITH CHECK (true);

CREATE TABLE public.key_holders (
  id uuid NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  name text NOT NULL,
  phone text,
  role text,
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.key_holders TO anon, authenticated;
GRANT ALL ON public.key_holders TO service_role;
ALTER TABLE public.key_holders ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Public full access key_holders" ON public.key_holders FOR ALL USING (true) WITH CHECK (true);

CREATE TABLE public.team_members (
  id uuid NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  name text NOT NULL,
  team text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.team_members TO anon, authenticated;
GRANT ALL ON public.team_members TO service_role;
ALTER TABLE public.team_members ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Public full access team_members" ON public.team_members FOR ALL USING (true) WITH CHECK (true);

CREATE TABLE public.roster_entries (
  id uuid NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  date date NOT NULL,
  shift text NOT NULL,
  team text NOT NULL,
  member_name text NOT NULL,
  status text NOT NULL,
  ot_start text,
  ot_end text,
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.roster_entries TO anon, authenticated;
GRANT ALL ON public.roster_entries TO service_role;
ALTER TABLE public.roster_entries ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Public full access roster_entries" ON public.roster_entries FOR ALL USING (true) WITH CHECK (true);

CREATE TABLE public.action_logs (
  id uuid NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  action text NOT NULL,
  block_label text,
  actor text,
  requestor_name text,
  detail text,
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.action_logs TO anon, authenticated;
GRANT ALL ON public.action_logs TO service_role;
ALTER TABLE public.action_logs ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Public full access action_logs" ON public.action_logs FOR ALL USING (true) WITH CHECK (true);
