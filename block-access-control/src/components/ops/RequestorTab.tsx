import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import {
  checkInBlock,
  checkOutBlock,
  fetchBlocksWithRequests,
  type BlockWithRequest,
} from "@/lib/ops";
import { statusBadge } from "./badges";

export function RequestorTab() {
  const qc = useQueryClient();
  const { data: blocks = [] } = useQuery({
    queryKey: ["blocks"],
    queryFn: fetchBlocksWithRequests,
  });

  const open = blocks.filter((b) => b.status !== "Locked");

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
    <div className="card">
      <h2>🙋 Requestor — All Open Requests</h2>
      <p style={{ color: "var(--m)", fontSize: 13, marginBottom: 16 }}>
        Every open block is shown here so you can avoid duplicate requests. Check in once a key
        holder unlocks your block, then check out when done.
      </p>
      {open.length === 0 ? (
        <div className="empty">No open requests</div>
      ) : (
        <table>
          <thead>
            <tr>
              <th>Block</th>
              <th>Requestor</th>
              <th>Company</th>
              <th>Reason</th>
              <th>Status</th>
              <th>Action</th>
            </tr>
          </thead>
          <tbody>
            {open.map((b) => (
              <tr key={b.id}>
                <td>
                  <b>{b.block_label}</b>
                </td>
                <td>{b.request.requestor_name}</td>
                <td>{b.request.company}</td>
                <td>{b.reason}</td>
                <td>{statusBadge(b.status)}</td>
                <td className="actions">
                  {b.status === "Unlocked" && (
                    <button
                      className="btn-ok"
                      disabled={checkIn.isPending}
                      onClick={() => checkIn.mutate(b)}
                    >
                      Check In
                    </button>
                  )}
                  {b.status === "Checked In" && (
                    <button
                      className="btn-wa"
                      disabled={checkOut.isPending}
                      onClick={() => checkOut.mutate(b)}
                    >
                      Check Out
                    </button>
                  )}
                  {b.status === "Pending" && (
                    <span style={{ color: "var(--m)", fontSize: 12 }}>Awaiting unlock</span>
                  )}
                  {b.status === "Awaiting Lock" && (
                    <span style={{ color: "var(--m)", fontSize: 12 }}>Awaiting lock-back</span>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </div>
  );
}
