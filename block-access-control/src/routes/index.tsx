import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { Toaster } from "sonner";
import { RooftopDashboardTab, AttendanceDashboardTab, StaffLocationTab } from "@/components/ops/DashboardTab";
import { RequestTab } from "@/components/ops/RequestTab";
import { RequestorTab } from "@/components/ops/RequestorTab";
import { KeyHolderTab } from "@/components/ops/KeyHolderTab";
import { AttendanceTab } from "@/components/ops/AttendanceTab";
import { ManageTab } from "@/components/ops/ManageTab";
import { AppLogo } from "@/components/ops/AppLogo";
import { useActionNotifications } from "@/hooks/useActionNotifications";

export const Route = createFileRoute("/")({
  ssr: false,
  head: () => ({
    meta: [
      { title: "Tengah Ops Dashboard" },
      {
        name: "description",
        content:
          "Rooftop access control and staff attendance dashboard for Tengah operations.",
      },
    ],
  }),
  component: Index,
});

type Tab = "dashboard" | "attendanceDash" | "staffLoc" | "request" | "requestor" | "keyholder" | "attendance" | "manage";

const TABS: { id: Tab; label: string }[] = [
  { id: "attendanceDash", label: "📊 Attendance Dashboard" },
  { id: "staffLoc", label: "📍 Staff Location" },
  { id: "dashboard", label: "🏢 Rooftop Dashboard" },
  { id: "request", label: "📝 Rooftop Request" },
  { id: "requestor", label: "🙋 Requestor" },
  { id: "keyholder", label: "🔑 Key Holder" },
  { id: "attendance", label: "👥 Attendance" },
  { id: "manage", label: "⚙️ Manage" },
];

type Role = "admin" | "ops" | "requestor" | "keyholder";

const ROLE_ACCESS: Record<Role, Tab[]> = {
  admin: ["attendanceDash", "staffLoc", "dashboard", "request", "requestor", "keyholder", "attendance", "manage"],
  ops: ["attendanceDash", "staffLoc", "dashboard", "request", "requestor", "keyholder", "attendance"],

  requestor: ["requestor", "request"],
  keyholder: ["keyholder"],
};

const ROLE_PASSWORDS: Record<Exclude<Role, "requestor">, string> = {
  admin: "MyTengahOps123",
  ops: "TengahOps",
  keyholder: "Kurihara",
};

const ROLE_LABELS: Record<Role, string> = {
  admin: "Admin",
  ops: "Ops",
  requestor: "Requestor",
  keyholder: "Key Holder",
};

const ROLE_KEY = "opsRole";
const TAB_KEY = "opsActiveTab";

function LiveClock() {
  const [now, setNow] = useState(new Date());
  useEffect(() => {
    const t = setInterval(() => setNow(new Date()), 1000);
    return () => clearInterval(t);
  }, []);
  const date = now.toLocaleDateString("en-GB", { timeZone: "Asia/Singapore" });
  const time = now.toLocaleTimeString("en-GB", {
    timeZone: "Asia/Singapore",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  });
  return (
    <div className="clock">
      <b>{date}</b>
      <br />
      <span>{time} SGT</span>
    </div>
  );
}

function LoginScreen({ onLogin }: { onLogin: (role: Role) => void }) {
  const [selected, setSelected] = useState<Role>("admin");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");

  const needsPassword = selected !== "requestor";

  function submit() {
    setError("");
    if (!needsPassword) {
      onLogin(selected);
      return;
    }
    const expected = ROLE_PASSWORDS[selected as Exclude<Role, "requestor">];
    if (password === expected) {
      onLogin(selected);
    } else {
      setError("Incorrect password");
    }
  }

  return (
    <div className="ops">
      <div className="wrap" style={{ maxWidth: 420, marginTop: 60 }}>
        <header>
          <h1 style={{ display: "flex", alignItems: "center", gap: 10 }}>
            <AppLogo size={36} /> Tengah Ops Login
          </h1>
        </header>
        <div className="card" style={{ padding: 20 }}>
          <label style={{ display: "block", marginBottom: 8, fontWeight: 600 }}>
            Select role
          </label>
          <div className="tabs" style={{ marginBottom: 16, flexWrap: "wrap" }}>
            {(Object.keys(ROLE_LABELS) as Role[]).map((r) => (
              <button
                key={r}
                className={`tab ${selected === r ? "active" : ""}`}
                onClick={() => {
                  setSelected(r);
                  setPassword("");
                  setError("");
                }}
              >
                {ROLE_LABELS[r]}
              </button>
            ))}
          </div>

          {needsPassword && (
            <input
              type="password"
              placeholder="Password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && submit()}
              style={{ width: "100%", marginBottom: 12 }}
            />
          )}

          {error && (
            <div style={{ color: "var(--danger, #ef4444)", marginBottom: 12 }}>{error}</div>
          )}

          <button className="btn primary" style={{ width: "100%" }} onClick={submit}>
            Log in
          </button>
        </div>
      </div>
    </div>
  );
}

function Index() {
  const [role, setRole] = useState<Role | null>(null);

  useEffect(() => {
    const stored = localStorage.getItem(ROLE_KEY) as Role | null;
    if (stored && ROLE_ACCESS[stored]) setRole(stored);
  }, []);

  function login(r: Role) {
    localStorage.setItem(ROLE_KEY, r);
    setRole(r);
  }

  function logout() {
    localStorage.removeItem(ROLE_KEY);
    setRole(null);
  }

  if (!role) return <LoginScreen onLogin={login} />;

  return <Dashboard role={role} onLogout={logout} />;
}

function Dashboard({ role, onLogout }: { role: Role; onLogout: () => void }) {
  const allowed = ROLE_ACCESS[role];
  const visibleTabs = TABS.filter((t) => allowed.includes(t.id));
  const defaultTab = visibleTabs[0].id;
  const [tab, setTab] = useState<Tab>(defaultTab);
  useActionNotifications();

  useEffect(() => {
    const saved = sessionStorage.getItem(TAB_KEY) as Tab | null;
    if (saved && allowed.includes(saved)) {
      setTab(saved);
    } else {
      setTab(defaultTab);
    }
  }, [role, allowed, defaultTab]);

  function changeTab(next: Tab) {
    setTab(next);
    sessionStorage.setItem(TAB_KEY, next);
  }

  return (
    <div className="ops">
      <Toaster position="bottom-right" theme="dark" richColors />
      <div className="wrap">
        <div data-capture="dashboard">
          <header>
            <div className="header-title-row">
              <h1 style={{ display: "flex", alignItems: "center", gap: 10, margin: 0 }}>
                <AppLogo size={40} /> Tengah Ops Dashboard
              </h1>
            </div>
            <div className="header-meta-row">
              <LiveClock />
              <div style={{ display: "flex", alignItems: "center", gap: 10, flexShrink: 0 }}>
                <span style={{ fontSize: 12, opacity: 0.7 }}>{ROLE_LABELS[role]}</span>
                <button className="btn" onClick={onLogout}>
                  Log out
                </button>
              </div>
            </div>
          </header>

          <div className="tabs" style={{ marginBottom: 20 }}>
            {visibleTabs.map((t) => (
              <button
                key={t.id}
                className={`tab ${tab === t.id ? "active" : ""}`}
                onClick={() => changeTab(t.id)}
              >
                {t.label}
              </button>
            ))}
          </div>

          {tab === "staffLoc" && allowed.includes("staffLoc") && <StaffLocationTab />}
          {tab === "dashboard" && allowed.includes("dashboard") && <RooftopDashboardTab />}
          {tab === "attendanceDash" && allowed.includes("attendanceDash") && <AttendanceDashboardTab />}
          {tab === "request" && allowed.includes("request") && <RequestTab />}
          {tab === "requestor" && allowed.includes("requestor") && <RequestorTab />}
          {tab === "keyholder" && allowed.includes("keyholder") && <KeyHolderTab />}
          {tab === "attendance" && allowed.includes("attendance") && <AttendanceTab />}
          {tab === "manage" && allowed.includes("manage") && <ManageTab />}
        </div>
      </div>
    </div>
  );
}

