import type { BlockStatus, RosterStatus } from "@/lib/ops";

export function statusBadge(status: BlockStatus) {
  const map: Record<BlockStatus, string> = {
    Pending: "b-pending",
    Unlocked: "b-unlocked",
    "Checked In": "b-checked-in",
    "Awaiting Lock": "b-awaiting-lock",
    Locked: "b-locked",
  };
  return <span className={`badge ${map[status]}`}>{status}</span>;
}

export function rosterBadge(status: RosterStatus) {
  const label: Record<RosterStatus, string> = {
    present: "Present",
    mc: "MC",
    leave: "Leave",
    others: "Others",
  };
  return <span className={`badge b-${status}`}>{label[status]}</span>;
}
