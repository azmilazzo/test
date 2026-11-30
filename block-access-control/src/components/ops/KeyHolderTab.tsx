import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import {
  fetchBlocksWithRequests,
  fetchKeyHolders,
  lockBlock,
  unlockBlock,
  type BlockWithRequest,
} from "@/lib/ops";
import { statusBadge } from "./badges";

export function KeyHolderTab() {
  const qc = useQueryClient();
  const { data: blocks = [] } = useQuery({
    queryKey: ["blocks"],
    queryFn: fetchBlocksWithRequests,
  });
  const { data: keyHolders = [] } = useQuery({
    queryKey: ["keyHolders"],
    queryFn: fetchKeyHolders,
  });

  const [picks, setPicks] = useState<Record<string, string>>({});

  const pending = blocks.filter((b) => b.status === "Pending");
  const awaiting = blocks.filter((b) => b.status === "Awaiting Lock");

  const invalidate = () => {
    qc.invalidateQueries({ queryKey: ["blocks"] });
    qc.invalidateQueries({ queryKey: ["logs", 10] });
  };

  const unlock = useMutation({
    mutationFn: ({ b, kh }: { b: BlockWithRequest; kh: string }) => unlockBlock(b, kh),
    onSuccess: () => {
      toast.success("Unlocked");
      invalidate();
    },
    onError: (e: Error) => toast.error(e.message),
  });
  const lock = useMutation({
    mutationFn: ({ b, kh }: { b: BlockWithRequest; kh: string }) => lockBlock(b, kh),
    onSuccess: () => {
      toast.success("Locked");
      invalidate();
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const KhSelect = ({ id }: { id: string }) => (
    <select
      value={picks[id] ?? ""}
      onChange={(e) => setPicks((p) => ({ ...p, [id]: e.target.value }))}
      style={{ maxWidth: 160 }}
    >
      <option value="">Your name…</option>
      {keyHolders.map((k) => (
        <option key={k.id} value={k.name}>
          {k.name}
        </option>
      ))}
    </select>
  );

  const act = (
    b: BlockWithRequest,
    kind: "unlock" | "lock",
  ) => {
    const kh = picks[b.id];
    if (!kh) {
      toast.error("Select your name first");
      return;
    }
    if (kind === "unlock") unlock.mutate({ b, kh });
    else lock.mutate({ b, kh });
  };

  return (
    <div>
      {keyHolders.length === 0 && (
        <div className="card">
          <div className="empty">
            No key holders yet. Add them under the Manage tab before unlocking.
          </div>
        </div>
      )}

      <div className="card">
        <h2>🔑 Pending Requests — Unlock</h2>
        {pending.length === 0 ? (
          <div className="empty">No pending requests</div>
        ) : (
          <table>
            <thead>
              <tr>
                <th>Block</th>
                <th>Requestor</th>
                <th>Company</th>
                <th>Reason</th>
                <th>Key Holder</th>
                <th>Action</th>
              </tr>
            </thead>
            <tbody>
              {pending.map((b) => (
                <tr key={b.id}>
                  <td>
                    <b>{b.block_label}</b>
                  </td>
                  <td>{b.request.requestor_name}</td>
                  <td>{b.request.company}</td>
                  <td>{b.reason}</td>
                  <td>
                    <KhSelect id={b.id} />
                  </td>
                  <td className="actions">
                    <button
                      className="btn-p"
                      disabled={unlock.isPending}
                      onClick={() => act(b, "unlock")}
                    >
                      Unlock
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>

      <div className="card">
        <h2>🔒 Awaiting Lock — Lock Back</h2>
        {awaiting.length === 0 ? (
          <div className="empty">Nothing awaiting lock</div>
        ) : (
          <table>
            <thead>
              <tr>
                <th>Block</th>
                <th>Requestor</th>
                <th>Unlocked By</th>
                <th>Status</th>
                <th>Key Holder</th>
                <th>Action</th>
              </tr>
            </thead>
            <tbody>
              {awaiting.map((b) => (
                <tr key={b.id}>
                  <td>
                    <b>{b.block_label}</b>
                  </td>
                  <td>{b.request.requestor_name}</td>
                  <td>{b.unlocked_by ?? "—"}</td>
                  <td>{statusBadge(b.status)}</td>
                  <td>
                    <KhSelect id={b.id} />
                  </td>
                  <td className="actions">
                    <button
                      className="btn-lk"
                      disabled={lock.isPending}
                      onClick={() => act(b, "lock")}
                    >
                      Lock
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
