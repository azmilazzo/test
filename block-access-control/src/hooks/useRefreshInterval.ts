import { useEffect, useState } from "react";

const KEY = "dashboardRefreshMins";
const EVENT = "dashboard-refresh-mins-changed";
export const DEFAULT_REFRESH_MINS = 5;

export function getRefreshMins(): number {
  if (typeof window === "undefined") return DEFAULT_REFRESH_MINS;
  const raw = window.localStorage.getItem(KEY);
  const n = raw ? Number(raw) : NaN;
  return Number.isFinite(n) && n >= 0 ? n : DEFAULT_REFRESH_MINS;
}

export function setRefreshMins(mins: number) {
  window.localStorage.setItem(KEY, String(mins));
  window.dispatchEvent(new Event(EVENT));
}

export function useRefreshMins(): number {
  const [mins, setMins] = useState(DEFAULT_REFRESH_MINS);
  useEffect(() => {
    setMins(getRefreshMins());
    const handler = () => setMins(getRefreshMins());
    window.addEventListener(EVENT, handler);
    window.addEventListener("storage", handler);
    return () => {
      window.removeEventListener(EVENT, handler);
      window.removeEventListener("storage", handler);
    };
  }, []);
  return mins;
}
