import { useRef, useState } from "react";
import { toJpeg } from "html-to-image";
import { toast } from "sonner";

// Button that captures the nearest dashboard wrapper (header + tab content)
// and downloads it as a single JPG.
export function SavePageJpg({ filename }: { filename: string }) {
  const [busy, setBusy] = useState(false);
  const buttonRef = useRef<HTMLButtonElement>(null);

  async function save() {
    const el = buttonRef.current?.closest("[data-capture='dashboard']") as HTMLElement | null;
    if (!el) return;
    setBusy(true);
    try {
      const dataUrl = await toJpeg(el, {
        quality: 0.92,
        pixelRatio: 2,
        backgroundColor: "#0f172a",
        filter: (node) =>
          !(node instanceof HTMLElement && node.dataset.noCapture === "true"),
      });
      const stamp = new Date()
        .toLocaleString("sv-SE", { timeZone: "Asia/Singapore" })
        .replace(/[: ]/g, "-");
      const a = document.createElement("a");
      a.download = `${filename}-${stamp}.jpg`;
      a.href = dataUrl;
      a.click();
      toast.success("Page saved as JPG");
    } catch {
      toast.error("Could not save image");
    } finally {
      setBusy(false);
    }
  }

  return (
    <button
      ref={buttonRef}
      data-no-capture="true"
      className="btn primary save-jpg-btn"
      onClick={save}
      disabled={busy}
    >
      {busy ? "Saving…" : "📷 Save as JPG"}
    </button>
  );
}
