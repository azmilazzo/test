import * as XLSX from "xlsx";
import { fmtDateTimeSGT, type ActionLog } from "./ops";

function logRows(logs: ActionLog[]) {
  return logs.map((l) => ({
    "Date/Time (SGT)": fmtDateTimeSGT(l.created_at),
    Action: l.action,
    Block: l.block_label ?? "",
    Actor: l.actor ?? "",
    Requestor: l.requestor_name ?? "",
    Detail: l.detail ?? "",
  }));
}

export function exportLogsCsv(logs: ActionLog[]) {
  const rows = logRows(logs);
  const headers = Object.keys(
    rows[0] ?? {
      "Date/Time (SGT)": "",
      Action: "",
      Block: "",
      Actor: "",
      Requestor: "",
      Detail: "",
    },
  );
  const esc = (v: string) => `"${String(v).replace(/"/g, '""')}"`;
  const csv = [
    headers.map(esc).join(","),
    ...rows.map((r) => headers.map((h) => esc((r as Record<string, string>)[h])).join(",")),
  ].join("\n");
  download(
    new Blob([csv], { type: "text/csv;charset=utf-8;" }),
    `activity-logs-${Date.now()}.csv`,
  );
}

export function exportLogsXlsx(logs: ActionLog[]) {
  const ws = XLSX.utils.json_to_sheet(logRows(logs));
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, "Logs");
  XLSX.writeFile(wb, `activity-logs-${Date.now()}.xlsx`);
}

function download(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}
