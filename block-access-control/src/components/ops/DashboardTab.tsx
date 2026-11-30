import { useEffect, useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useRefreshMins } from "@/hooks/useRefreshInterval";
import { toast } from "sonner";
import {
  checkInBlock,
  checkOutBlock,
  fetchBlocksWithRequests,
  fetchLogs,
  fetchRoster,
  fetchTeamMembers,
  setMemberLocation,
  fmtDateTimeSGT,
  todaySGT,
  type BlockWithRequest,
  type RosterEntry,
  type RosterLocation,
} from "@/lib/ops";
import { statusBadge } from "./badges";
import { Avatar } from "./Avatar";
import { SavePageJpg } from "./SavePageJpg";

function useAutoRefresh() {
  const qc = useQueryClient();
  const refreshMins = useRefreshMins();
  useEffect(() => {
    if (!refreshMins || refreshMins <= 0) return;
    const t = setInterval(async () => {
      const y = window.scrollY;
      await qc.invalidateQueries();
      requestAnimationFrame(() => window.scrollTo(0, y));
    }, refreshMins * 60 * 1000);
    return () => clearInterval(t);
  }, [refreshMins, qc]);
}

function LocationRow({
  entry,
  photo,
  target,
  onMove,
  busy,
}: {
  entry: RosterEntry;
  photo: string | null | undefined;
  target: RosterLocation;
  onMove: (v: { entry: RosterEntry; location: RosterLocation }) => void;
  busy: boolean;
}) {
  return (
    <div className="loc-row">
      <div style={{ display: "flex", alignItems: "center", gap: 10, minWidth: 0 }}>
        <Avatar name={entry.member_name} photo={photo ?? null} />
        <div style={{ minWidth: 0 }}>
          <div className="name">{entry.member_name}</div>
          <span className="team-tag">
            {entry.team} · {entry.shift}
          </span>
        </div>
      </div>
      <button
        className={target === "CCKDO" ? "btn-p" : "btn-ok"}
        disabled={busy}
        onClick={() => onMove({ entry, location: target })}
      >
        {target === "CCKDO" ? "→ 🏢 CCKDO" : "→ 📍 On-Site"}
      </button>
    </div>
  );
}

// Shift windows in minutes from midnight (SGT)
const SHIFT_WINDOWS: Record<string, { start: number; end: number; otEnd: number }> = {
  Office: { start: 8 * 60, end: 17 * 60 + 30, otEnd: 20 * 60 },
  Day: { start: 8 * 60, end: 20 * 60, otEnd: 20 * 60 },
  Night: { start: 20 * 60, end: 8 * 60, otEnd: 8 * 60 }, // crosses midnight
};

function sgtNowParts() {
  const f = new Intl.DateTimeFormat("en-GB", {
    timeZone: "Asia/Singapore",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).format(new Date());
  const [h, m] = f.split(":").map(Number);
  return h * 60 + m;
}

function prevDay(dateStr: string) {
  const d = new Date(`${dateStr}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() - 1);
  return d.toISOString().slice(0, 10);
}

// Is this roster entry within its working window right now?
function isOnDutyNow(entry: RosterEntry, mins: number, today: string): boolean {
  const w = SHIFT_WINDOWS[entry.shift];
  if (!w) return entry.date === today;
  const end = entry.is_ot ? w.otEnd : w.end;
  if (entry.shift === "Night") {
    // entry dated D runs from 20:00 D until end next morning
    if (entry.date === today) return mins >= w.start;
    if (entry.date === prevDay(today)) return mins < end;
    return false;
  }
  if (entry.date !== today) return false;
  return mins >= w.start && mins < end;
}

export function StaffLocationTab() {
  useAutoRefresh();
  const qc = useQueryClient();
  const [nowMins, setNowMins] = useState(sgtNowParts);
  useEffect(() => {
    const t = setInterval(() => setNowMins(sgtNowParts()), 30000);
    return () => clearInterval(t);
  }, []);
  const { data: roster = [] } = useQuery({
    queryKey: ["roster"],
    queryFn: fetchRoster,
  });
  const { data: members = [] } = useQuery({
    queryKey: ["teamMembers"],
    queryFn: fetchTeamMembers,
  });

  const photoMap = useMemo(() => {
    const m: Record<string, string | null> = {};
    members.forEach((mem) => (m[mem.name] = mem.photo_url));
    return m;
  }, [members]);

  const today = todaySGT();
  const present = roster.filter(
    (r) => r.status === "present" && isOnDutyNow(r, nowMins, today),
  );
  const onSite = present.filter((r) => (r.location ?? "On-Site") === "On-Site");
  const cckdo = present.filter((r) => r.location === "CCKDO");

  const move = useMutation({
    mutationFn: ({ entry, location }: { entry: RosterEntry; location: RosterLocation }) =>
      setMemberLocation(entry, location),
    onSuccess: (_d, v) => {
      toast.success(`${v.entry.member_name} moved to ${v.location}`);
      qc.invalidateQueries({ queryKey: ["roster"] });
      qc.invalidateQueries({ queryKey: ["logs", 10] });
    },
    onError: (e: Error) => toast.error(e.message),
  });

  return (
    <div>
      <div className="grid grid-3 stat-boxes" style={{ marginBottom: 16 }}>
        <div className="stat stat-sm s-ok">
          <div className="n">{onSite.length}</div>
          <div className="l">On-Site</div>
        </div>
        <div className="stat stat-sm s-ot">
          <div className="n">{cckdo.length}</div>
          <div className="l">CCKDO</div>
        </div>
        <div className="stat stat-sm">
          <div className="n">{present.length}</div>
          <div className="l">On Duty</div>
        </div>
      </div>

      <div className="grid grid-2">
        <div className="card">
          <h2>📍 On-Site</h2>
          {onSite.length === 0 ? (
            <div className="empty">Nobody on-site</div>
          ) : (
            onSite.map((r) => (
              <LocationRow
                key={r.id}
                entry={r}
                photo={photoMap[r.member_name]}
                target="CCKDO"
                onMove={move.mutate}
                busy={move.isPending}
              />
            ))
          )}
        </div>
        <div className="card">
          <h2>🏢 CCKDO</h2>
          {cckdo.length === 0 ? (
            <div className="empty">Nobody at CCKDO</div>
          ) : (
            cckdo.map((r) => (
              <LocationRow
                key={r.id}
                entry={r}
                photo={photoMap[r.member_name]}
                target="On-Site"
                onMove={move.mutate}
                busy={move.isPending}
              />
            ))
          )}
        </div>
      </div>
      <SavePageJpg filename="staff-location" />
    </div>
  );
}

export function AttendanceDashboardTab() {
  useAutoRefresh();
  const { data: roster = [] } = useQuery({
    queryKey: ["roster"],
    queryFn: fetchRoster,
  });
  const { data: members = [] } = useQuery({
    queryKey: ["teamMembers"],
    queryFn: fetchTeamMembers,
  });

  const photoMap = useMemo(() => {
    const m: Record<string, string | null> = {};
    members.forEach((mem) => (m[mem.name] = mem.photo_url));
    return m;
  }, [members]);

  const today = todaySGT();
  const todayRoster = roster.filter((r) => r.date === today);
  const present = todayRoster.filter((r) => r.status === "present");
  const dayShift = present.filter((r) => r.shift === "Day");
  const nightShift = present.filter((r) => r.shift === "Night");
  const officeHrs = present.filter((r) => r.shift === "Office");
  const mc = todayRoster.filter((r) => r.status === "mc");
  const leave = todayRoster.filter((r) => r.status === "leave");
  const others = todayRoster.filter((r) => r.status === "others");
  const ot = todayRoster.filter((r) => r.is_ot);
  const otDay = ot.filter((r) => r.shift === "Day");
  const otNight = ot.filter((r) => r.shift === "Night");
  const otOffice = ot.filter((r) => r.shift === "Office");

  // Members with no roster entry today are on Off Day, grouped by team
  const rosteredNames = new Set(todayRoster.map((r) => r.member_name));
  const offDayByTeam = useMemo(() => {
    const m: Record<string, string[]> = {};
    members.forEach((mem) => {
      if (rosteredNames.has(mem.name)) return;
      (m[mem.team] ??= []).push(mem.name);
    });
    return m;
  }, [members, todayRoster]);
  const offDayTeams = Object.keys(offDayByTeam).sort();
  const offDayCount = offDayTeams.reduce((sum, team) => sum + offDayByTeam[team].length, 0);

  // Overall strength = every rostered category plus off day
  const totalStaffCount = present.length + mc.length + leave.length + others.length + offDayCount;

  return (
    <div>
      <div className="grid grid-7" style={{ marginBottom: 16 }}>
        <div className="stat">
          <div className="n">{present.length}</div>
          <div className="l">Staffs Present Today</div>
        </div>
        <div className="stat s-ot">
          <div className="n">{ot.length}</div>
          <div className="l">On OT Today</div>
        </div>
        <div className="stat s-wa">
          <div className="n">{mc.length}</div>
          <div className="l">Medical Leave</div>
        </div>
        <div className="stat s-lk">
          <div className="n">{leave.length}</div>
          <div className="l">On Leave</div>
        </div>
        <div className="stat s-off">
          <div className="n">{offDayCount}</div>
          <div className="l">Off Day</div>
        </div>
        <div className="stat s-others">
          <div className="n">{others.length}</div>
          <div className="l">Others</div>
        </div>
        <div className="stat s-ok">
          <div className="n">{totalStaffCount}</div>
          <div className="l">Total Staff Members</div>
        </div>
      </div>

      <div className="grid grid-2">

        <div className="card">
          <h2>👥 Today's Attendance</h2>
          <NameGroup title="☀️ Day Shift" names={dayShift.map((r) => r.member_name)} cls="b-present" photos={photoMap} />
          <NameGroup title="🌙 Night Shift" names={nightShift.map((r) => r.member_name)} cls="b-present" photos={photoMap} />
          <NameGroup title="🏢 Office Hours" names={officeHrs.map((r) => r.member_name)} cls="b-present" photos={photoMap} />
          <NameGroup title="MC" names={mc.map((r) => r.member_name)} cls="b-mc" photos={photoMap} />
          <NameGroup title="On Leave" names={leave.map((r) => r.member_name)} cls="b-leave" photos={photoMap} />
          <RemarksGroup entries={others} photos={photoMap} />
        </div>
        <div className="card">
          <h2>⏰ Today's Overtime</h2>
          {ot.length === 0 ? (
            <div className="empty">No overtime today</div>
          ) : (
            <>
              <NameGroup title="☀️ OT — Day Shift" names={otDay.map((r) => r.member_name)} cls="b-ot" photos={photoMap} />
              <NameGroup title="🌙 OT — Night Shift" names={otNight.map((r) => r.member_name)} cls="b-ot" photos={photoMap} />
              <NameGroup title="🏢 OT — Office Hours" names={otOffice.map((r) => r.member_name)} cls="b-ot" photos={photoMap} />
            </>
          )}
        </div>
        <div className="card">
          <h2>🌴 Today's Members Off Day</h2>
          {offDayTeams.length === 0 ? (
            <div className="empty">Nobody on off day</div>
          ) : (
            offDayTeams.map((team) => (
              <NameGroup key={team} title={`👥 ${team}`} names={offDayByTeam[team]} cls="b-leave" photos={photoMap} />
            ))
          )}
        </div>
      </div>
      <SavePageJpg filename="attendance-dashboard" />
    </div>
  );
}

function RemarksGroup({
  entries,
  photos,
}: {
  entries: RosterEntry[];
  photos: Record<string, string | null>;
}) {
  return (
    <div style={{ marginBottom: 14 }}>
      <label style={{ marginTop: 0 }}>Others ({entries.length})</label>
      {entries.length === 0 ? (
        <span style={{ color: "var(--m)", fontSize: 13 }}>—</span>
      ) : (
        <div className="remarks-list">
          {entries.map((entry) => (
            <div key={entry.id} className="remark-item">
              <Avatar name={entry.member_name} photo={photos[entry.member_name]} size={28} />
              <div>
                <strong>{entry.member_name}</strong>
                <span>{entry.remarks ?? "—"}</span>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

export function RooftopDashboardTab() {
  useAutoRefresh();
  const qc = useQueryClient();
  const { data: blocks = [] } = useQuery({
    queryKey: ["blocks"],
    queryFn: fetchBlocksWithRequests,
  });
  const { data: logs = [] } = useQuery({
    queryKey: ["logs", 10],
    queryFn: () => fetchLogs(10),
  });

  const onRooftop = blocks.filter((b) => b.status === "Checked In");
  const pending = blocks.filter((b) => b.status === "Pending");
  const unlocked = blocks.filter((b) => b.status === "Unlocked");
  const awaiting = blocks.filter((b) => b.status === "Awaiting Lock");

  const invalidate = () => {
    qc.invalidateQueries({ queryKey: ["blocks"] });
    qc.invalidateQueries({ queryKey: ["logs", 10] });
  };

  const checkIn = useMutation({
    mutationFn: (b: BlockWithRequest) => checkInBlock(b, blocks),
    onSuccess: () => {
      toast.success("Checked in");
      invalidate();
    },
    onError: (e: Error) => toast.error(e.message),
  });
  const checkOut = useMutation({
    mutationFn: (b: BlockWithRequest) => checkOutBlock(b),
    onSuccess: () => {
      toast.success("Checked out");
      invalidate();
    },
    onError: (e: Error) => toast.error(e.message),
  });

  return (
    <div>
      <div className="grid grid-4" style={{ marginBottom: 16 }}>
        <div className="stat s-ok">
          <div className="n">{onRooftop.length}</div>
          <div className="l">On Rooftop Now</div>
        </div>
        <div className="stat s-wa">
          <div className="n">{pending.length}</div>
          <div className="l">Pending Rooftop</div>
        </div>
        <div className="stat">
          <div className="n">{unlocked.length}</div>
          <div className="l">Unlocked</div>
        </div>
        <div className="stat s-lk">
          <div className="n">{awaiting.length}</div>
          <div className="l">Awaiting Lock</div>
        </div>
      </div>

      <div className="card">
        <h2>
          <span className="pulse" />🏢 Currently On Rooftop
        </h2>
        <BlockTable
          blocks={onRooftop}
          empty="Nobody on the rooftop"
          action={(b) => (
            <button
              className="btn-wa"
              disabled={checkOut.isPending}
              onClick={() => checkOut.mutate(b)}
            >
              Check Out
            </button>
          )}
        />
      </div>

      <div className="card">
        <h2>🚪 Unlocked — Ready to Check In</h2>
        <BlockTable
          blocks={unlocked}
          empty="No unlocked blocks"
          action={(b) => (
            <button
              className="btn-ok"
              disabled={checkIn.isPending}
              onClick={() => checkIn.mutate(b)}
            >
              Check In
            </button>
          )}
        />
      </div>

      <div className="card">
        <h2>🔒 Awaiting Lock-Back</h2>
        <BlockTable blocks={awaiting} empty="Nothing awaiting lock" />
      </div>

      <div className="card">
        <h2>⏳ Pending Rooftop Requests</h2>
        <BlockTable blocks={pending} empty="No pending requests" />
      </div>

      <div className="card">
        <h2>📜 Last 10 Actions</h2>
        {logs.length === 0 ? (
          <div className="empty">No activity yet</div>
        ) : (
          <table>
            <thead>
              <tr>
                <th>Date/Time (SGT)</th>
                <th>Action</th>
                <th>Block</th>
                <th>Actor</th>
                <th>Detail</th>
              </tr>
            </thead>
            <tbody>
              {logs.map((l) => (
                <tr key={l.id}>
                  <td>{fmtDateTimeSGT(l.created_at)}</td>
                  <td>{l.action}</td>
                  <td>{l.block_label ?? "—"}</td>
                  <td>{l.actor ?? "—"}</td>
                  <td>{l.detail ?? "—"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
      <SavePageJpg filename="rooftop-dashboard" />
    </div>
  );
}

function NameGroup({
  title,
  names,
  cls,
  photos,
}: {
  title: string;
  names: string[];
  cls: string;
  photos: Record<string, string | null>;
}) {
  return (
    <div style={{ marginBottom: 14 }}>
      <label style={{ marginTop: 0 }}>
        {title} ({names.length})
      </label>
      {names.length === 0 ? (
        <span style={{ color: "var(--m)", fontSize: 13 }}>—</span>
      ) : (
        <div className="names-list">
          {names.map((n, i) => (
            <span key={i} className={`badge badge-avatar ${cls}`}>
              <Avatar name={n} photo={photos[n]} size={22} />
              {n}
            </span>
          ))}
        </div>
      )}
    </div>
  );
}

export function BlockTable({
  blocks,
  empty,
  action,
}: {
  blocks: BlockWithRequest[];
  empty: string;
  action?: (b: BlockWithRequest) => React.ReactNode;
}) {
  if (blocks.length === 0) return <div className="empty">{empty}</div>;
  return (
    <table>
      <thead>
        <tr>
          <th>Block</th>
          <th>Requestor</th>
          <th>Company</th>
          <th>Reason</th>
          <th>Status</th>
          {action && <th>Action</th>}
        </tr>
      </thead>
      <tbody>
        {blocks.map((b) => (
          <tr key={b.id}>
            <td>
              <b>{b.block_label}</b>
            </td>
            <td>{b.request.requestor_name}</td>
            <td>{b.request.company}</td>
            <td>{b.reason}</td>
            <td>{statusBadge(b.status)}</td>
            {action && <td className="actions">{action(b)}</td>}
          </tr>
        ))}
      </tbody>
    </table>
  );
}
