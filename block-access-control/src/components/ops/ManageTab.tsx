import { useEffect, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import {
  addKeyHolder,
  addTeamMember,
  clearLogs,
  deleteKeyHolder,
  deleteTeamMember,
  fetchKeyHolders,
  fetchLogs,
  fetchTeamMembers,
  saveSetting,
} from "@/lib/ops";
import { exportLogsCsv, exportLogsXlsx } from "@/lib/exportLogs";
import { compressImage } from "@/lib/image";
import { Avatar } from "./Avatar";
import { AppLogo, LOGO_SETTING_KEY } from "./AppLogo";
import { getRefreshMins, setRefreshMins } from "@/hooks/useRefreshInterval";

const TEAMS = ["Team A", "Team B", "Team C", "Team D", "Office Hours"];

export function ManageTab() {
  const qc = useQueryClient();
  const { data: keyHolders = [] } = useQuery({
    queryKey: ["keyHolders"],
    queryFn: fetchKeyHolders,
  });
  const { data: members = [] } = useQuery({
    queryKey: ["teamMembers"],
    queryFn: fetchTeamMembers,
  });

  const [khName, setKhName] = useState("");
  const [khPhone, setKhPhone] = useState("");
  const [tmName, setTmName] = useState("");
  const [tmTeam, setTmTeam] = useState("Team A");
  const [tmPhoto, setTmPhoto] = useState<string | null>(null);
  const [refreshMins, setRefreshMinsState] = useState<number>(5);
  useEffect(() => setRefreshMinsState(getRefreshMins()), []);

  const saveLogo = useMutation({
    mutationFn: (dataUrl: string) => saveSetting(LOGO_SETTING_KEY, dataUrl),
    onSuccess: () => {
      toast.success("Logo updated");
      qc.invalidateQueries({ queryKey: ["setting", LOGO_SETTING_KEY] });
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const addKh = useMutation({
    mutationFn: () => addKeyHolder(khName.trim(), khPhone.trim()),
    onSuccess: () => {
      toast.success("Key holder added");
      qc.invalidateQueries({ queryKey: ["keyHolders"] });
      setKhName("");
      setKhPhone("");
    },
    onError: (e: Error) => toast.error(e.message),
  });
  const delKh = useMutation({
    mutationFn: (id: string) => deleteKeyHolder(id),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["keyHolders"] }),
  });
  const addTm = useMutation({
    mutationFn: () => addTeamMember(tmName.trim(), tmTeam, tmPhoto),
    onSuccess: () => {
      toast.success("Member added");
      qc.invalidateQueries({ queryKey: ["teamMembers"] });
      setTmName("");
      setTmPhoto(null);
    },
    onError: (e: Error) => toast.error(e.message),
  });
  const delTm = useMutation({
    mutationFn: (id: string) => deleteTeamMember(id),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["teamMembers"] }),
  });

  const doExport = async (kind: "csv" | "xlsx") => {
    const logs = await fetchLogs();
    if (logs.length === 0) {
      toast.error("No logs to export");
      return;
    }
    if (kind === "csv") exportLogsCsv(logs);
    else exportLogsXlsx(logs);
    toast.success(`Exported ${logs.length} log(s)`);
  };

  const clearAll = useMutation({
    mutationFn: clearLogs,
    onSuccess: () => {
      toast.success("All activity logs cleared");
      qc.invalidateQueries({ queryKey: ["logs"] });
    },
    onError: (e: Error) => toast.error(e.message),
  });

  return (
    <div>
      <div className="card">
        <h2>🖼️ Dashboard Logo</h2>
        <p style={{ color: "var(--m)", fontSize: 13, marginBottom: 12 }}>
          This logo appears next to the title on every page. Upload a new image to replace it.
        </p>
        <div style={{ display: "flex", alignItems: "center", gap: 16 }}>
          <AppLogo size={64} />
          <div>
            <label style={{ marginTop: 0 }}>Upload new logo</label>
            <input
              type="file"
              accept="image/*"
              disabled={saveLogo.isPending}
              onChange={async (e) => {
                const file = e.target.files?.[0];
                if (!file) return;
                try {
                  const dataUrl = await compressImage(file, 256, 0.85);
                  saveLogo.mutate(dataUrl);
                } catch {
                  toast.error("Could not process image");
                }
                e.target.value = "";
              }}
            />
          </div>
        </div>
      </div>

      <div className="card">
        <h2>🔄 Dashboard Auto-Refresh</h2>
        <p style={{ color: "var(--m)", fontSize: 13, marginBottom: 12 }}>
          When the Dashboard tab is open, it refreshes automatically at this interval. Set to 0 to disable.
        </p>
        <div className="inline-form">
          <div>
            <label style={{ marginTop: 0 }}>Interval (minutes)</label>
            <input
              type="number"
              min={0}
              value={refreshMins}
              onChange={(e) => setRefreshMinsState(Number(e.target.value))}
            />
          </div>
          <button
            className="btn-p"
            onClick={() => {
              const v = Math.max(0, Math.floor(refreshMins || 0));
              setRefreshMinsState(v);
              setRefreshMins(v);
              toast.success(v > 0 ? `Auto-refresh every ${v} min` : "Auto-refresh disabled");
            }}
          >
            Save
          </button>
        </div>
      </div>

      <div className="card">
        <h2>📤 Export Activity Logs</h2>
        <p style={{ color: "var(--m)", fontSize: 13, marginBottom: 12 }}>
          Every action (unlock, check in/out, lock, requests, rosters) is logged.
        </p>
        <div className="quick-row">
          <button className="btn-p" onClick={() => doExport("csv")}>
            ⬇️ Export CSV
          </button>
          <button className="btn-ok" onClick={() => doExport("xlsx")}>
            ⬇️ Export Excel (.xlsx)
          </button>
          <button
            className="btn-da"
            disabled={clearAll.isPending}
            onClick={() => {
              if (confirm("Clear ALL activity logs? This cannot be undone.")) {
                clearAll.mutate();
              }
            }}
          >
            🗑️ Clear All Logs
          </button>
        </div>
      </div>


      <div className="card">
        <h2>🗝️ Key Holders</h2>
        <div className="inline-form">
          <div>
            <label style={{ marginTop: 0 }}>Name</label>
            <input value={khName} onChange={(e) => setKhName(e.target.value)} />
          </div>
          <div>
            <label style={{ marginTop: 0 }}>Phone</label>
            <input value={khPhone} onChange={(e) => setKhPhone(e.target.value)} />
          </div>
          <button
            className="btn-p"
            disabled={!khName.trim() || addKh.isPending}
            onClick={() => addKh.mutate()}
          >
            Add
          </button>
        </div>
        {keyHolders.length > 0 && (
          <table style={{ marginTop: 16 }}>
            <thead>
              <tr>
                <th>Name</th>
                <th>Phone</th>
                <th></th>
              </tr>
            </thead>
            <tbody>
              {keyHolders.map((k) => (
                <tr key={k.id}>
                  <td>{k.name}</td>
                  <td>{k.phone ?? "—"}</td>
                  <td className="actions">
                    <button className="btn-da" onClick={() => delKh.mutate(k.id)}>
                      Remove
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>

      <div className="card">
        <h2>👥 Team Members (for attendance)</h2>
        <div className="inline-form">
          <div>
            <label style={{ marginTop: 0 }}>Name</label>
            <input value={tmName} onChange={(e) => setTmName(e.target.value)} />
          </div>
          <div>
            <label style={{ marginTop: 0 }}>Team</label>
            <select value={tmTeam} onChange={(e) => setTmTeam(e.target.value)}>
              {TEAMS.map((t) => (
                <option key={t} value={t}>
                  {t}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label style={{ marginTop: 0 }}>Photo</label>
            <input
              type="file"
              accept="image/*"
              onChange={async (e) => {
                const file = e.target.files?.[0];
                if (!file) return;
                try {
                  setTmPhoto(await compressImage(file));
                } catch {
                  toast.error("Could not process image");
                }
              }}
            />
          </div>
          <button
            className="btn-p"
            disabled={!tmName.trim() || addTm.isPending}
            onClick={() => addTm.mutate()}
          >
            Add
          </button>
        </div>
        {tmPhoto && (
          <div style={{ marginTop: 10, display: "flex", alignItems: "center", gap: 8 }}>
            <Avatar name={tmName || "?"} photo={tmPhoto} size={48} />
            <span style={{ color: "var(--m)", fontSize: 13 }}>Photo ready (compressed)</span>
          </div>
        )}
        {members.length > 0 && (
          <table style={{ marginTop: 16 }}>
            <thead>
              <tr>
                <th>Photo</th>
                <th>Name</th>
                <th>Team</th>
                <th></th>
              </tr>
            </thead>
            <tbody>
              {members.map((m) => (
                <tr key={m.id}>
                  <td>
                    <Avatar name={m.name} photo={m.photo_url} />
                  </td>
                  <td>{m.name}</td>
                  <td>{m.team}</td>
                  <td className="actions">
                    <button className="btn-da" onClick={() => delTm.mutate(m.id)}>
                      Remove
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </div>
  );
}
