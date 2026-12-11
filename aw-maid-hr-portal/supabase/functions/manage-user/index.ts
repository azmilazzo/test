// manage-user — A.W. Maid Agency HR Portal
// SHOWCASE PATH: the super admin creates a member's login with a temporary
// password (no email is sent); the member signs in with username (resolved
// to email via the get_email_for_username RPC) or email, then changes their
// own password in-app. The super admin can reset a password.
// The invite-user Edge Function is the later real-use option (needs custom
// SMTP via Resend + a verified sender domain before invite emails deliver).
//
// Caller must be super_admin or management (checked via profiles.role,
// linked through profiles.auth_user_id); else 403. Management has admin
// access: they can create, reset and remove staff/management accounts.
// Nobody can create a super_admin, and the super admin account itself
// cannot be removed or password-reset by management.
//
// POST body dispatches on `action`:
//   { action: "create", name, username, email, password, role, title, profile_id? }
//     -> creates auth user (email_confirm: true), then either:
//        * profile_id given: LINKS the existing unlinked staff profile to
//          the new auth user (UPDATE auth_user_id + username WHERE id =
//          profile_id AND auth_user_id IS NULL). Errors if the profile is
//          not found or already linked. No duplicate profile is created.
//        * no profile_id: inserts a new profile row (fresh profile id,
//          auth_user_id = new auth user id) and a zero 2027 entitlements
//          row if role is staff.
//        Returns { ok: true, user_id, username }.
//   { action: "reset-password", user_id, new_password }
//     -> sets a new password for an existing user. Returns { ok: true }.
// All failures return { error } JSON and never leak internals.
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

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const USERNAME_RE = /^[a-z0-9._-]{3,32}$/;
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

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
  // the auth user id). Super admin and management may manage accounts.
  const { data: callerProfile, error: profileErr } = await admin
    .from("profiles")
    .select("id, role")
    .eq("auth_user_id", caller.id)
    .single();
  if (profileErr || (callerProfile?.role !== "super_admin" && callerProfile?.role !== "management")) {
    return json(403, { error: "Admin access only" });
  }

  let body: Record<string, unknown>;
  try {
    body = await req.json();
  } catch {
    return json(400, { error: "Invalid JSON body" });
  }
  const action = body.action;

  if (action === "create") {
    const name = typeof body.name === "string" ? body.name.trim() : "";
    const username = typeof body.username === "string" ? body.username.trim().toLowerCase() : "";
    const email = typeof body.email === "string" ? body.email.trim().toLowerCase() : "";
    const password = typeof body.password === "string" ? body.password : "";
    const role = typeof body.role === "string" ? body.role.trim() : "";
    const title = typeof body.title === "string" ? body.title.trim() : "";
    const profileId = typeof body.profile_id === "string" ? body.profile_id.trim() : "";
    if (!name || !title) return json(400, { error: "name and title are required" });
    if (!USERNAME_RE.test(username)) {
      return json(400, { error: "username must be 3-32 lowercase letters, digits, . _ or -" });
    }
    if (!EMAIL_RE.test(email)) return json(400, { error: "a valid email is required" });
    if (password.length < 8) return json(400, { error: "password must be at least 8 characters" });
    if (role !== "staff" && role !== "management") {
      return json(400, { error: "role must be staff or management" });
    }
    if (profileId && !UUID_RE.test(profileId)) {
      return json(400, { error: "profile_id must be a valid UUID" });
    }

    if (profileId) {
      // Link mode: the staff record already exists (created by the super
      // admin or seeded); it must be unlinked and the username must be free.
      const { data: target, error: targetErr } = await admin
        .from("profiles")
        .select("id, auth_user_id, username")
        .eq("id", profileId)
        .maybeSingle();
      if (targetErr || !target) return json(404, { error: "profile not found" });
      if (target.auth_user_id) return json(409, { error: "profile is already linked to a login" });
      const { data: nameClash } = await admin
        .from("profiles")
        .select("id")
        .eq("username", username)
        .neq("id", profileId)
        .maybeSingle();
      if (nameClash) return json(409, { error: "username already exists" });
    } else {
      const { data: existing } = await admin
        .from("profiles")
        .select("id")
        .eq("username", username)
        .maybeSingle();
      if (existing) return json(409, { error: "username already exists" });
    }

    const { data: created, error: createErr } = await admin.auth.admin.createUser({
      email,
      password,
      email_confirm: true,
      user_metadata: { name, role, title, username },
    });
    if (createErr || !created?.user) return json(400, { error: "Could not create user" });
    const newUserId = created.user.id;

    if (profileId) {
      // Link the existing profile; do NOT create a duplicate profile row.
      // .select('id') returns the linked row; an empty result means the
      // profile was linked by someone else between the check and the update.
      const { data: linked, error: linkErr } = await admin
        .from("profiles")
        .update({ auth_user_id: newUserId, username })
        .eq("id", profileId)
        .is("auth_user_id", null)
        .select("id");
      if (linkErr || !linked || linked.length === 0) {
        return json(500, { error: "User created but profile could not be linked" });
      }
      return json(200, { ok: true, user_id: newUserId, username, profile_id: profileId });
    }

    // Fresh profile: profile id is a new UUID, linked via auth_user_id.
    const { data: newProfile, error: profileInsertErr } = await admin
      .from("profiles")
      .insert({ username, name, title, role, auth_user_id: newUserId })
      .select("id")
      .single();
    if (profileInsertErr || !newProfile) {
      return json(500, { error: "User created but profile could not be saved" });
    }
    if (role === "staff") {
      const { error: entErr } = await admin.from("entitlements").insert({
        profile_id: newProfile.id, year: 2027, al: 0, ccl: 0, carry_al: 0,
      });
      if (entErr) return json(500, { error: "User created but entitlements could not be saved" });
    }
    return json(200, { ok: true, user_id: newUserId, username, profile_id: newProfile.id });
  }

  if (action === "reset-password") {
    const userId = typeof body.user_id === "string" ? body.user_id.trim() : "";
    const newPassword = typeof body.new_password === "string" ? body.new_password : "";
    if (!UUID_RE.test(userId)) return json(400, { error: "a valid user_id is required" });
    if (newPassword.length < 8) {
      return json(400, { error: "password must be at least 8 characters" });
    }
    if (callerProfile.role !== "super_admin") {
      const { data: target } = await admin
        .from("profiles")
        .select("role")
        .eq("auth_user_id", userId)
        .maybeSingle();
      if (target?.role === "super_admin") {
        return json(403, { error: "The super admin password cannot be reset here" });
      }
    }
    const { error: updateErr } = await admin.auth.admin.updateUserById(userId, {
      password: newPassword,
    });
    if (updateErr) return json(400, { error: "Could not reset password" });
    return json(200, { ok: true });
  }

  if (action === "delete") {
    const profileId = typeof body.profile_id === "string" ? body.profile_id.trim() : "";
    if (!UUID_RE.test(profileId)) {
      return json(400, { error: "a valid profile_id is required" });
    }
    const { data: target, error: targetErr } = await admin
      .from("profiles")
      .select("id, role, auth_user_id")
      .eq("id", profileId)
      .maybeSingle();
    if (targetErr || !target) return json(404, { error: "user not found" });
    if (target.role === "super_admin") {
      return json(403, { error: "The super admin cannot be removed" });
    }
    if (target.auth_user_id && target.auth_user_id === caller.id) {
      return json(403, { error: "You cannot remove your own account" });
    }
    // Storage files first (best effort): payslip PDFs and MC photos.
    const { data: slips } = await admin
      .from("payslips").select("pdf_path").eq("staff_id", profileId);
    if (slips && slips.length) {
      await admin.storage.from("payslips").remove(slips.map((s) => s.pdf_path));
    }
    const { data: mcs } = await admin
      .from("leave_requests").select("mc_path").eq("staff_id", profileId)
      .not("mc_path", "is", null);
    if (mcs && mcs.length) {
      await admin.storage.from("mc-images").remove(mcs.map((m) => m.mc_path));
    }
    // Detach references from other people's records and the pair rule.
    await admin.from("leave_requests").update({ decided_by: null })
      .eq("decided_by", profileId);
    const { data: pair } = await admin
      .from("pair_rule").select("employee_a, employee_b").eq("id", 1).maybeSingle();
    if (pair && (pair.employee_a === profileId || pair.employee_b === profileId)) {
      await admin.from("pair_rule")
        .update({ enabled: false, employee_a: null, employee_b: null }).eq("id", 1);
    }
    // The person's own records, then the profile, then the login.
    const delPayslips = await admin.from("payslips").delete().eq("staff_id", profileId);
    if (delPayslips.error) return json(500, { error: "Could not remove user records" });
    const delLeave = await admin.from("leave_requests").delete().eq("staff_id", profileId);
    if (delLeave.error) return json(500, { error: "Could not remove user records" });
    const delRates = await admin.from("salary_rates").delete().eq("employee_id", profileId);
    if (delRates.error) return json(500, { error: "Could not remove user records" });
    const delOverrides = await admin.from("payroll_overrides").delete().eq("employee_id", profileId);
    if (delOverrides.error) return json(500, { error: "Could not remove user records" });
    const delEnt = await admin.from("entitlements").delete().eq("profile_id", profileId);
    if (delEnt.error) return json(500, { error: "Could not remove user records" });
    const { error: profErr } = await admin.from("profiles").delete().eq("id", profileId);
    if (profErr) return json(500, { error: "Could not remove user" });
    if (target.auth_user_id) {
      const { error: authErr } = await admin.auth.admin.deleteUser(target.auth_user_id);
      if (authErr) {
        return json(500, { error: "User removed, but the login could not be deleted" });
      }
    }
    return json(200, { ok: true });
  }

  return json(400, { error: "action must be create, reset-password or delete" });
});
