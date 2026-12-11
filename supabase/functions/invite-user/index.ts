// invite-user — A.W. Maid Agency HR Portal
// LATER REAL-USE OPTION ONLY. Do NOT use for the showcase.
// The built-in Supabase email sender only delivers to the project's own
// organisation team members (max 2 emails/hour for the whole project) and
// CANNOT invite staff to their own email addresses. Invite-by-email only
// works once a real sender is connected: custom SMTP in Supabase Auth
// settings (Resend) + a verified sender domain.
// Note: inviteUserByEmail still creates the user record even if the email
// itself is not delivered.
// Showcase path is the manage-user Edge Function (admin creates logins
// with temp passwords; no email needed).
//
// POST body: { name, email, role, title }
// Caller must be super_admin (checked via profiles.role, linked through
// profiles.auth_user_id). Returns
// { ok: true, user_id } or { error } — never leaks internals.
// Required secrets (set with `supabase secrets set`): SUPABASE_URL,
// SUPABASE_ANON_KEY, SUPABASE_SERVICE_ROLE_KEY.

import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

function json(status: number, body: Record<string, unknown>) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (req.method !== "POST") return json(405, { error: "Method not allowed" });

  const url = Deno.env.get("SUPABASE_URL") ?? "";
  const anonKey = Deno.env.get("SUPABASE_ANON_KEY") ?? "";
  const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "";
  if (!url || !anonKey || !serviceKey) return json(500, { error: "Server misconfigured" });

  const authHeader = req.headers.get("Authorization") ?? "";
  if (!authHeader.toLowerCase().startsWith("bearer ")) {
    return json(401, { error: "Missing authorization" });
  }

  // Caller client (anon key + caller's JWT) — only used to identify the caller.
  const callerClient = createClient(url, anonKey, {
    global: { headers: { Authorization: authHeader } },
  });
  const { data: { user: caller }, error: callerErr } = await callerClient.auth.getUser();
  if (callerErr || !caller) return json(401, { error: "Invalid session" });

  // Service-role client — bypasses RLS; used for the role check + admin calls.
  const admin = createClient(url, serviceKey, {
    auth: { autoRefreshToken: false, persistSession: false },
  });

  // Caller profile is linked through auth_user_id (profiles.id is no longer
  // the auth user id). Only role super_admin may invite accounts.
  const { data: callerProfile, error: profileErr } = await admin
    .from("profiles")
    .select("id, role")
    .eq("auth_user_id", caller.id)
    .single();
  if (profileErr || callerProfile?.role !== "super_admin") {
    return json(403, { error: "Super admin only" });
  }

  let body: { name?: unknown; email?: unknown; role?: unknown; title?: unknown };
  try {
    body = await req.json();
  } catch {
    return json(400, { error: "Invalid JSON body" });
  }
  const name = typeof body.name === "string" ? body.name.trim() : "";
  const email = typeof body.email === "string" ? body.email.trim().toLowerCase() : "";
  const role = typeof body.role === "string" ? body.role.trim() : "";
  const title = typeof body.title === "string" ? body.title.trim() : "";
  if (!name || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || !title) {
    return json(400, { error: "name, a valid email and title are required" });
  }
  if (role !== "staff" && role !== "management") {
    return json(400, { error: "role must be staff or management" });
  }
  const username = email.split("@")[0].toLowerCase();

  const { data: invited, error: inviteErr } = await admin.auth.admin.inviteUserByEmail(
    email,
    { data: { name, role, title, username } },
  );
  if (inviteErr || !invited?.user) return json(400, { error: "Could not send invite" });
  const newUserId = invited.user.id;

  // Fresh profile: profile id is a new UUID, linked via auth_user_id.
  const { data: newProfile, error: profileInsertErr } = await admin
    .from("profiles")
    .insert({ username, name, title, role, auth_user_id: newUserId })
    .select("id")
    .single();
  if (profileInsertErr || !newProfile) {
    return json(500, { error: "Invite created but profile could not be saved" });
  }

  if (role === "staff") {
    const { error: entErr } = await admin.from("entitlements").insert({
      profile_id: newProfile.id, year: 2027, al: 0, ccl: 0, carry_al: 0,
    });
    if (entErr) return json(500, { error: "Invite created but entitlements could not be saved" });
  }

  const { error: auditErr } = await admin.from("invites").insert({
    email, name, role, invited_by: callerProfile.id,
  });
  if (auditErr) return json(500, { error: "Invite created but audit record could not be saved" });

  return json(200, { ok: true, user_id: newUserId, profile_id: newProfile.id });
});
