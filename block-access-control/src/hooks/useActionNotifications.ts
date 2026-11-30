import { useEffect, useRef } from "react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import type { ActionLog } from "@/lib/ops";

// Actions we want to raise a notification alert for.
const ALERT_ACTIONS: Record<string, string> = {
  "Request submitted": "📝",
  Unlocked: "🚪",
  Locked: "🔒",
  "Checked in": "✅",
  "Checked out": "🚶",
};

function beep() {
  try {
    const Ctx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!Ctx) return;
    const ctx = new Ctx();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.type = "sine";
    osc.frequency.value = 880;
    gain.gain.setValueAtTime(0.15, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + 0.35);
    osc.start();
    osc.stop(ctx.currentTime + 0.35);
    osc.onended = () => ctx.close();
  } catch {
    /* ignore audio errors */
  }
}

// Subscribes to new activity-log rows and shows a toast + sound alert.
export function useActionNotifications() {
  const started = useRef(false);
  useEffect(() => {
    if (started.current) return;
    started.current = true;

    const channel = supabase
      .channel("action-log-alerts")
      .on(
        "postgres_changes",
        { event: "INSERT", schema: "public", table: "action_logs" },
        (payload) => {
          const log = payload.new as ActionLog;
          const icon = ALERT_ACTIONS[log.action];
          if (!icon) return;
          const parts = [
            log.block_label ? `Block ${log.block_label}` : null,
            log.requestor_name ?? log.actor,
          ].filter(Boolean);
          beep();
          toast(`${icon} ${log.action}`, {
            description: parts.join(" · ") || log.detail || undefined,
          });
        },
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, []);
}
