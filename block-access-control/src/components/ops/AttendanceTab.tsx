import { useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import {
  clearRoster,
  ddmmyyyy,
  deleteRosterEntry,
  fetchRoster,
  fetchTeamMembers,
  submitRoster,
  todaySGT,
  type RosterEntry,
  type RosterStatus,
  type RosterLocation,
} from "@/lib/ops";
import { rosterBadge } from "./badges";
import { Avatar } from "./Avatar";

const SHIFTS = [
  { v: "Day", label: "☀️ Day (8AM - 8PM)" },
  { v: "Night", label: "🌙 Night (8PM - 8AM)" },
  { v: "Office", label: "🏢 Office Hours (8AM - 5:30PM)" },
];
const TEAMS = ["Team A", "Team B", "Team C", "Team D", "Office Hours"];

interface MemberState {
  status: RosterStatus;
  is_ot: boolean;
  location: RosterLocation;
  remarks: string;
}


export function AttendanceTab() {
  const qc = useQueryClient();
  const { data: members = [] } = useQuery({
    queryKey: ["teamMembers"],
    queryFn: fetchTeamMembers,
  });
  const { data: roster = [] } = useQuery({ queryKey: ["roster"], queryFn: fetchRoster });

  const [date, setDate] = useState(todaySGT());
  const [shift, setShift] = useState("Day");
  const [team, setTeam] = useState("Team A");
  const [states, setStates] = useState<Record<string, MemberState>>({});
  const [excluded, setExcluded] = useState<Set<string>>(new Set());
  const [histDate, setHistDate] = useState("");

  const teamMembers = useMemo(
    () => members.filter((m) => m.team === team),
    [members, team],
  );

  // Members actually included in this submission (OT-only cases can exclude the rest).
  const includedMembers = useMemo(
    () => teamMembers.filter((m) => !excluded.has(m.name)),
    [teamMembers, excluded],
  );

  const toggleExclude = (name: string) =>
    setExcluded((prev) => {
      const next = new Set(prev);
      if (next.has(name)) next.delete(name);
      else next.add(name);
      return next;
    });

  const getState = (name: string): MemberState =>
    states[name] ?? { status: "present", is_ot: false, location: "On-Site", remarks: "" };

  const setStatus = (name: string, status: RosterStatus) =>
    setStates((p) => ({ ...p, [name]: { ...getState(name), status } }));
  const setOtFlag = (name: string, is_ot: boolean) =>
    setStates((p) => ({ ...p, [name]: { ...getState(name), is_ot } }));
  const setLocation = (name: string, location: RosterLocation) =>
    setStates((p) => ({ ...p, [name]: { ...getState(name), location } }));
  const setRemarks = (name: string, remarks: string) =>
    setStates((p) => ({ ...p, [name]: { ...getState(name), remarks } }));

  const setAll = (status: RosterStatus) =>
    setStates((p) => {
      const next = { ...p };
      includedMembers.forEach((m) => {
        const cur = p[m.name] ?? { status: "present", is_ot: false, location: "On-Site" as RosterLocation, remarks: "" };
        next[m.name] = { ...cur, status };
      });
      return next;
    });

  const counts = useMemo(() => {
    const c = { present: 0, ot: 0, mc: 0, leave: 0, others: 0 };
    includedMembers.forEach((m) => {
      const s = getState(m.name);
      c[s.status]++;
      if (s.is_ot) c.ot++;
    });
    return c;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [includedMembers, states]);

  const submit = useMutation({
    mutationFn: () =>
      submitRoster(
        includedMembers.map((m) => {
          const s = getState(m.name);
          return {
            date,
            shift,
            team,
            member_name: m.name,
            status: s.status,
            is_ot: s.is_ot,
            location: s.location,
            remarks: s.status === "others" ? s.remarks.trim() : null,
          };
        }),
      ),
    onSuccess: () => {
      toast.success("Roster submitted");
      qc.invalidateQueries({ queryKey: ["roster"] });
      qc.invalidateQueries({ queryKey: ["logs", 10] });
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const clearHistory = useMutation({
    mutationFn: clearRoster,
    onSuccess: () => {
      toast.success("Attendance history cleared");
      qc.invalidateQueries({ queryKey: ["roster"] });
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const deleteEntry = useMutation({
    mutationFn: (entry: RosterEntry) => deleteRosterEntry(entry),
    onSuccess: (_data, entry) => {
      toast.success(`Deleted ${entry.member_name}'s record`);
      qc.invalidateQueries({ queryKey: ["roster"] });
      qc.invalidateQueries({ queryKey: ["logs", 10] });
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const handleSubmit = () => {
    if (teamMembers.length === 0) {
      toast.error("No team members for this team. Add them under Manage.");
      return;
    }
    if (includedMembers.length === 0) {
      toast.error("All members are excluded. Include at least one.");
      return;
    }
    const missingRemarks = includedMembers.find((member) => {
      const state = getState(member.name);
      return state.status === "others" && !state.remarks.trim();
    });
    if (missingRemarks) {
      toast.error(`Enter remarks for ${missingRemarks.name}.`);
      return;
    }
    submit.mutate();
  };

  const history = roster.filter((r) => !histDate || r.date === histDate);

  const STATUS_BTNS: { s: RosterStatus; label: string; cls: string }[] = [
    { s: "present", label: "Present", cls: "btn-ok" },
    { s: "mc", label: "MC", cls: "btn-wa" },
    { s: "leave", label: "Leave", cls: "btn-p" },
    { s: "others", label: "Others", cls: "btn-g" },
  ];

  return (
    <div>
      <div className="card">
        <h2>👥 Submit Daily Roster</h2>
        <div className="grid grid-3">
          <div>
            <label>Date</label>
            <input type="date" value={date} onChange={(e) => setDate(e.target.value)} />
          </div>
          <div>
            <label>Shift</label>
            <select value={shift} onChange={(e) => setShift(e.target.value)}>
              {SHIFTS.map((s) => (
                <option key={s.v} value={s.v}>
                  {s.label}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label>Team</label>
            <select value={team} onChange={(e) => setTeam(e.target.value)}>
              {TEAMS.map((t) => (
                <option key={t} value={t}>
                  {t}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="quick-row" style={{ marginTop: 16 }}>
          <button className="btn-ok" onClick={() => setAll("present")}>
            ✅ All Present
          </button>
          <button className="btn-wa" onClick={() => setAll("mc")}>
            🏥 All MC
          </button>
          <button className="btn-p" onClick={() => setAll("leave")}>
            🏖️ All Leave
          </button>
        </div>

        {teamMembers.length === 0 ? (
          <div className="empty">No members in {team}. Add them under the Manage tab.</div>
        ) : (
          teamMembers.map((m) => {
            const s = getState(m.name);
            const isExcluded = excluded.has(m.name);
            return (
              <div
                key={m.id}
                className={`roster-member border-${s.status}`}
                style={isExcluded ? { opacity: 0.5 } : undefined}
              >
                <div className="top-row">
                  <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
                    <Avatar name={m.name} photo={m.photo_url} />
                    <div>
                      <span className="name">{m.name}</span>
                      <span className="team-tag">{m.team}</span>
                    </div>
                  </div>
                  <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                    {isExcluded ? (
                      <span className="team-tag">Excluded</span>
                    ) : (
                      rosterBadge(s.status)
                    )}
                    <button
                      className={isExcluded ? "btn-ok" : "btn-da"}
                      onClick={() => toggleExclude(m.name)}
                    >
                      {isExcluded ? "Include" : "Exclude"}
                    </button>
                  </div>
                </div>
                {!isExcluded && (
                  <>
                    <div className="status-btns">
                      {STATUS_BTNS.map((b) => (
                        <button
                          key={b.s}
                          className={`${b.cls} ${s.status === b.s ? "selected" : ""}`}
                          onClick={() => setStatus(m.name, b.s)}
                        >
                          {b.label}
                        </button>
                      ))}
                    </div>
                    <label className="ot-toggle" style={{ marginTop: 10, display: "flex", alignItems: "center", gap: 8, cursor: "pointer" }}>
                      <input
                        type="checkbox"
                        checked={s.is_ot}
                        onChange={(e) => setOtFlag(m.name, e.target.checked)}
                      />
                      <span>⏰ On Overtime (OT)</span>
                    </label>
                    {s.status === "present" && (
                      <div className="status-btns" style={{ marginTop: 8 }}>
                        {(["On-Site", "CCKDO"] as RosterLocation[]).map((loc) => (
                          <button
                            key={loc}
                            className={`btn-g ${s.location === loc ? "selected" : ""}`}
                            onClick={() => setLocation(m.name, loc)}
                          >
                            {loc === "On-Site" ? "📍 On-Site" : "🏢 CCKDO"}
                          </button>
                        ))}
                      </div>
                    )}
                    {s.status === "others" && (
                      <div className="remarks-field">
                        <label htmlFor={`remarks-${m.id}`}>Remarks</label>
                        <textarea
                          id={`remarks-${m.id}`}
                          value={s.remarks}
                          maxLength={500}
                          required
                          placeholder="Enter required remarks"
                          onChange={(e) => setRemarks(m.name, e.target.value)}
                        />
                        <span className="char-count">{s.remarks.length}/500</span>
                      </div>
                    )}
                  </>
                )}
              </div>
            );
          })

        )}

        <div className="roster-summary">
          <div className="item">
            <div className="n" style={{ color: "var(--ok)" }}>
              {counts.present}
            </div>
            <div className="l">Present</div>
          </div>
          <div className="item">
            <div className="n" style={{ color: "var(--ot)" }}>
              {counts.ot}
            </div>
            <div className="l">On OT</div>
          </div>
          <div className="item">
            <div className="n" style={{ color: "var(--wa)" }}>
              {counts.mc}
            </div>
            <div className="l">MC</div>
          </div>
          <div className="item">
            <div className="n" style={{ color: "var(--pr)" }}>
              {counts.leave}
            </div>
            <div className="l">Leave</div>
          </div>
          <div className="item">
            <div className="n" style={{ color: "var(--ac)" }}>
              {counts.others}
            </div>
            <div className="l">Others</div>
          </div>
        </div>

        <div style={{ marginTop: 16 }}>
          <button className="btn-ok" disabled={submit.isPending} onClick={handleSubmit}>
            ✅ Submit Roster
          </button>
        </div>
      </div>

      <div className="card">
        <h2>📜 Attendance History</h2>
        <div className="quick-row">
          <input
            type="date"
            value={histDate}
            onChange={(e) => setHistDate(e.target.value)}
            style={{ maxWidth: 200 }}
          />
          <button className="btn-g" onClick={() => setHistDate("")}>
            Clear
          </button>
          <button
            className="btn-da"
            disabled={clearHistory.isPending}
            onClick={() => {
              if (confirm("Clear ALL attendance history? This cannot be undone.")) {
                clearHistory.mutate();
              }
            }}
          >
            🗑️ Clear History
          </button>
        </div>

        {history.length === 0 ? (
          <div className="empty">No records</div>
        ) : (
          <div className="table-scroll">
          <table>
            <thead>
              <tr>
                <th>Date</th>
                <th>Shift</th>
                <th>Team</th>
                <th>Name</th>
                <th>Status</th>
                <th>Location</th>
                <th>OT</th>
                <th>Remarks</th>
                <th>Action</th>
              </tr>
            </thead>
            <tbody>
              {history.map((r) => (
                <tr key={r.id}>
                  <td>{ddmmyyyy(r.date)}</td>
                  <td>{r.shift}</td>
                  <td>{r.team}</td>
                  <td>{r.member_name}</td>
                  <td>{rosterBadge(r.status)}</td>
                  <td>{r.status === "present" ? r.location ?? "On-Site" : "—"}</td>
                  <td>{r.is_ot ? "⏰ OT" : "—"}</td>
                  <td>{r.status === "others" ? r.remarks ?? "—" : "—"}</td>
                  <td>
                    <button
                      className="btn-da"
                      disabled={deleteEntry.isPending}
                      onClick={() => {
                        if (
                          confirm(
                            `Delete ${r.member_name}'s record for ${ddmmyyyy(r.date)} (${r.shift} / ${r.team})? This cannot be undone.`,
                          )
                        ) {
                          deleteEntry.mutate(r);
                        }
                      }}
                    >
                      🗑️ Delete
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          </div>
        )}
      </div>
    </div>
  );
}
