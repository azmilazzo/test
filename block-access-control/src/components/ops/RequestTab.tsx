import { useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { createRequest } from "@/lib/ops";

interface BlockInput {
  block_label: string;
  reason: string;
}

export function RequestTab() {
  const qc = useQueryClient();
  const [name, setName] = useState("");
  const [company, setCompany] = useState("");
  const [contact, setContact] = useState("");
  const [blocks, setBlocks] = useState<BlockInput[]>([{ block_label: "", reason: "" }]);

  const reset = () => {
    setName("");
    setCompany("");
    setContact("");
    setBlocks([{ block_label: "", reason: "" }]);
  };

  const submit = useMutation({
    mutationFn: () =>
      createRequest({
        requestor_name: name.trim(),
        company: company.trim(),
        contact: contact.trim(),
        blocks: blocks.map((b) => ({
          block_label: b.block_label.trim(),
          reason: b.reason.trim(),
        })),
      }),
    onSuccess: () => {
      toast.success("Request submitted");
      qc.invalidateQueries({ queryKey: ["blocks"] });
      qc.invalidateQueries({ queryKey: ["logs", 10] });
      reset();
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const handleSubmit = () => {
    if (!name.trim() || !company.trim() || !contact.trim()) {
      toast.error("Fill in name, company and contact");
      return;
    }
    const valid = blocks.filter((b) => b.block_label.trim() && b.reason.trim());
    if (valid.length === 0) {
      toast.error("Add at least one block with a reason");
      return;
    }
    setBlocks(valid);
    submit.mutate();
  };

  const setBlock = (i: number, key: keyof BlockInput, v: string) =>
    setBlocks((prev) => prev.map((b, idx) => (idx === i ? { ...b, [key]: v } : b)));

  return (
    <div className="card" style={{ maxWidth: 800, margin: "0 auto" }}>
      <h2>📝 Request Rooftop Access</h2>
      <div className="grid grid-3">
        <div>
          <label>Full Name *</label>
          <input value={name} onChange={(e) => setName(e.target.value)} />
        </div>
        <div>
          <label>Company / Contractor *</label>
          <input value={company} onChange={(e) => setCompany(e.target.value)} />
        </div>
        <div>
          <label>Contact Number *</label>
          <input value={contact} onChange={(e) => setContact(e.target.value)} />
        </div>
      </div>

      <label>📍 Blocks & Reasons (add multiple — each block is tracked separately)</label>
      {blocks.map((b, i) => (
        <div className="block-row" key={i}>
          {blocks.length > 1 && (
            <button
              className="rm"
              onClick={() => setBlocks((prev) => prev.filter((_, idx) => idx !== i))}
            >
              ×
            </button>
          )}
          <div className="row-grid">
            <div>
              <label style={{ marginTop: 0 }}>Block (e.g. 123C)</label>
              <input
                value={b.block_label}
                onChange={(e) => setBlock(i, "block_label", e.target.value)}
              />
            </div>
            <div>
              <label style={{ marginTop: 0 }}>Reason</label>
              <input value={b.reason} onChange={(e) => setBlock(i, "reason", e.target.value)} />
            </div>
          </div>
        </div>
      ))}

      <button
        className="add-block-btn"
        onClick={() => setBlocks((prev) => [...prev, { block_label: "", reason: "" }])}
      >
        + Add Another Block
      </button>

      <div style={{ marginTop: 16 }}>
        <button className="btn-p" disabled={submit.isPending} onClick={handleSubmit}>
          Submit Request
        </button>
      </div>
    </div>
  );
}
