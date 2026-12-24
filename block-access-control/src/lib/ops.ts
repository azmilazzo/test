import { supabase } from "@/integrations/supabase/client";

export type BlockStatus =
  | "Pending"
  | "Unlocked"
  | "Checked In"
  | "Awaiting Lock"
  | "Locked";

export interface RequestRow {
  id: string;
  requestor_name: string;
  company: string;
  contact: string;
  created_at: string;
}

export interface BlockRow {
  id: string;
  request_id: string;
  block_label: string;
  reason: string;
  status: BlockStatus;
  unlocked_by: string | null;
  unlocked_at: string | null;
  checked_in_at: string | null;
  checked_out_at: string | null;
  locked_by: string | null;
  locked_at: string | null;
  created_at: string;
}

export interface BlockWithRequest extends BlockRow {
  request: RequestRow;
}

export interface KeyHolder {
  id: string;
  name: string;
  phone: string | null;
  role: string | null;
  created_at: string;
}

export interface TeamMember {
  id: string;
  name: string;
  team: string;
  photo_url: string | null;
  created_at: string;
}

export type RosterStatus = "present" | "mc" | "leave" | "others";

export type RosterLocation = "On-Site" | "CCKDO";

export interface RosterEntry {
  id: string;
  date: string;
  shift: string;
  team: string;
  member_name: string;
  status: RosterStatus;
  is_ot: boolean;
  location: RosterLocation;
  remarks: string | null;
  created_at: string;
}


export interface ActionLog {
  id: string;
  action: string;
  block_label: string | null;
  actor: string | null;
  requestor_name: string | null;
  detail: string | null;
  created_at: string;
}

/* ---------- Singapore time helpers ---------- */

const SGT = "Asia/Singapore";

export function fmtDateTimeSGT(iso: string | null): string {
  if (!iso) return "—";
  const d = new Date(iso);
  const date = d.toLocaleDateString("en-GB", { timeZone: SGT });
  const time = d.toLocaleTimeString("en-GB", {
    timeZone: SGT,
    hour: "2-digit",
    minute: "2-digit",
  });
  return `${date} ${time}`;
}

export function fmtDateSGT(iso: string | null): string {
  if (!iso) return "—";
  return new Date(iso).toLocaleDateString("en-GB", { timeZone: SGT });
}

// today's date as yyyy-mm-dd in SGT (for date columns / defaults)
export function todaySGT(): string {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: SGT,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date());
  return parts; // en-CA gives yyyy-mm-dd
}

// dd/mm/yyyy for a plain date string (yyyy-mm-dd)
export function ddmmyyyy(dateStr: string): string {
  const [y, m, d] = dateStr.split("-");
  if (!y || !m || !d) return dateStr;
  return `${d}/${m}/${y}`;
}

/* ---------- logging ---------- */

export async function logAction(entry: {
  action: string;
  block_label?: string | null;
  actor?: string | null;
  requestor_name?: string | null;
  detail?: string | null;
}) {
  await supabase.from("action_logs").insert({
    action: entry.action,
    block_label: entry.block_label ?? null,
    actor: entry.actor ?? null,
    requestor_name: entry.requestor_name ?? null,
    detail: entry.detail ?? null,
  });
}

/* ---------- fetchers ---------- */

export async function fetchBlocksWithRequests(): Promise<BlockWithRequest[]> {
  const { data, error } = await supabase
    .from("request_blocks")
    .select("*, request:requests(*)")
    .order("created_at", { ascending: true });
  if (error) throw error;
  return (data ?? []) as unknown as BlockWithRequest[];
}

export async function fetchKeyHolders(): Promise<KeyHolder[]> {
  const { data, error } = await supabase
    .from("key_holders")
    .select("*")
    .order("name");
  if (error) throw error;
  return data ?? [];
}

export async function fetchTeamMembers(): Promise<TeamMember[]> {
  const { data, error } = await supabase
    .from("team_members")
    .select("*")
    .order("team")
    .order("name");
  if (error) throw error;
  return data ?? [];
}

export async function fetchRoster(): Promise<RosterEntry[]> {
  const { data, error } = await supabase
    .from("roster_entries")
    .select("*")
    .order("created_at", { ascending: false });
  if (error) throw error;
  return (data ?? []) as RosterEntry[];
}

export async function fetchLogs(limit?: number): Promise<ActionLog[]> {
  let q = supabase
    .from("action_logs")
    .select("*")
    .order("created_at", { ascending: false });
  if (limit) q = q.limit(limit);
  const { data, error } = await q;
  if (error) throw error;
  return data ?? [];
}

export async function clearLogs() {
  const { error } = await supabase
    .from("action_logs")
    .delete()
    .not("id", "is", null);
  if (error) throw error;
}

export async function clearRoster() {
  const { error } = await supabase
    .from("roster_entries")
    .delete()
    .not("id", "is", null);
  if (error) throw error;
}

export async function deleteRosterEntry(entry: RosterEntry) {
  const { error } = await supabase
    .from("roster_entries")
    .delete()
    .eq("id", entry.id);
  if (error) throw error;
  await logAction({
    action: "Roster entry deleted",
    detail: `${ddmmyyyy(entry.date)} ${entry.shift} / ${entry.team} — ${entry.member_name} (${entry.status})`,
  });
}

/* ---------- app settings ---------- */

export async function fetchSetting(key: string): Promise<string | null> {
  const { data, error } = await (supabase as any)
    .from("app_settings")
    .select("value")
    .eq("key", key)
    .maybeSingle();
  if (error) throw error;
  return (data?.value as string | undefined) ?? null;
}

export async function saveSetting(key: string, value: string) {
  const { error } = await (supabase as any)
    .from("app_settings")
    .upsert({ key, value, updated_at: new Date().toISOString() });
  if (error) throw error;
}

/* ---------- block lifecycle mutations ---------- */

export async function createRequest(input: {
  requestor_name: string;
  company: string;
  contact: string;
  blocks: { block_label: string; reason: string }[];
}) {
  const { data: req, error } = await supabase
    .from("requests")
    .insert({
      requestor_name: input.requestor_name,
      company: input.company,
      contact: input.contact,
    })
    .select()
    .single();
  if (error) throw error;

  const rows = input.blocks.map((b) => ({
    request_id: req.id,
    block_label: b.block_label,
    reason: b.reason,
    status: "Pending",
  }));
  const { error: bErr } = await supabase.from("request_blocks").insert(rows);
  if (bErr) throw bErr;

  await logAction({
    action: "Request submitted",
    actor: input.requestor_name,
    requestor_name: input.requestor_name,
    detail: `${input.blocks.length} block(s): ${input.blocks
      .map((b) => b.block_label)
      .join(", ")}`,
  });
}

export async function unlockBlock(block: BlockWithRequest, keyholder: string) {
  const { error } = await supabase
    .from("request_blocks")
    .update({
      status: "Unlocked",
      unlocked_by: keyholder,
      unlocked_at: new Date().toISOString(),
    })
    .eq("id", block.id)
    .eq("status", "Pending");
  if (error) throw error;
  await logAction({
    action: "Unlocked",
    block_label: block.block_label,
    actor: keyholder,
    requestor_name: block.request.requestor_name,
    detail: `Unlocked for ${block.request.requestor_name}`,
  });
}

export async function checkInBlock(
  block: BlockWithRequest,
  allBlocks: BlockWithRequest[],
) {
  // guard: same requestor cannot be checked in at two blocks simultaneously
  const activeElsewhere = allBlocks.some(
    (b) =>
      b.id !== block.id &&
      b.status === "Checked In" &&
      b.request.requestor_name.trim().toLowerCase() ===
        block.request.requestor_name.trim().toLowerCase(),
  );
  if (activeElsewhere) {
    throw new Error(
      `${block.request.requestor_name} is already checked in at another block. Check out first.`,
    );
  }
  const { error } = await supabase
    .from("request_blocks")
    .update({
      status: "Checked In",
      checked_in_at: new Date().toISOString(),
    })
    .eq("id", block.id)
    .eq("status", "Unlocked");
  if (error) throw error;
  await logAction({
    action: "Checked in",
    block_label: block.block_label,
    actor: block.request.requestor_name,
    requestor_name: block.request.requestor_name,
  });
}

export async function checkOutBlock(block: BlockWithRequest) {
  const { error } = await supabase
    .from("request_blocks")
    .update({
      status: "Awaiting Lock",
      checked_out_at: new Date().toISOString(),
    })
    .eq("id", block.id)
    .eq("status", "Checked In");
  if (error) throw error;
  await logAction({
    action: "Checked out",
    block_label: block.block_label,
    actor: block.request.requestor_name,
    requestor_name: block.request.requestor_name,
  });
}

export async function lockBlock(block: BlockWithRequest, keyholder: string) {
  const { error } = await supabase
    .from("request_blocks")
    .update({
      status: "Locked",
      locked_by: keyholder,
      locked_at: new Date().toISOString(),
    })
    .eq("id", block.id)
    .eq("status", "Awaiting Lock");
  if (error) throw error;
  await logAction({
    action: "Locked",
    block_label: block.block_label,
    actor: keyholder,
    requestor_name: block.request.requestor_name,
    detail: `Locked back by ${keyholder}`,
  });
}

export async function setMemberLocation(
  entry: RosterEntry,
  location: RosterLocation,
) {
  const { error } = await supabase
    .from("roster_entries")
    .update({ location })
    .eq("id", entry.id);
  if (error) throw error;
  await logAction({
    action: location === "CCKDO" ? "Moved to CCKDO" : "Moved On-Site",
    actor: entry.member_name,
    detail: `${entry.member_name} (${entry.team} / ${entry.shift}) is now at ${location}`,
  });
}

/* ---------- directory + roster mutations ---------- */

export async function addKeyHolder(name: string, phone: string) {
  const { error } = await supabase
    .from("key_holders")
    .insert({ name, phone: phone || null });
  if (error) throw error;
}

export async function deleteKeyHolder(id: string) {
  const { error } = await supabase.from("key_holders").delete().eq("id", id);
  if (error) throw error;
}

export async function addTeamMember(
  name: string,
  team: string,
  photo_url: string | null,
) {
  const { error } = await supabase
    .from("team_members")
    .insert({ name, team, photo_url });
  if (error) throw error;
}

export async function deleteTeamMember(id: string) {
  const { error } = await supabase.from("team_members").delete().eq("id", id);
  if (error) throw error;
}

export async function submitRoster(
  entries: Omit<RosterEntry, "id" | "created_at">[],
) {
  const normalizedEntries = entries.map((entry) => {
    const remarks = entry.remarks?.trim() || null;
    if (entry.status === "others" && !remarks) {
      throw new Error(`Remarks are required for ${entry.member_name}.`);
    }
    if (remarks && remarks.length > 500) {
      throw new Error(`Remarks for ${entry.member_name} must be 500 characters or fewer.`);
    }
    return { ...entry, remarks: entry.status === "others" ? remarks : null };
  });

  // remove existing entries for same date+shift+team first (resubmit)
  if (normalizedEntries.length) {
    const { date, shift, team } = normalizedEntries[0];
    await supabase
      .from("roster_entries")
      .delete()
      .eq("date", date)
      .eq("shift", shift)
      .eq("team", team);
  }
  const { error } = await supabase.from("roster_entries").insert(normalizedEntries);
  if (error) throw error;
  await logAction({
    action: "Roster submitted",
    detail: normalizedEntries.length
      ? `${ddmmyyyy(normalizedEntries[0].date)} ${normalizedEntries[0].shift} / ${normalizedEntries[0].team} — ${normalizedEntries.length} member(s)`
      : "",
  });
}
