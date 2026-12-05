"use client";

import { useCallback, useEffect, useRef } from "react";
import { useToast } from "../../components/ui/Toast";
import type { WorkspaceView } from "../../store/selectors";
import type { DispatchResult } from "./useGameController";

// Wraps a contract dispatch so every semantic action (install, remove, connect, power,
// check, hand over) raises an on-screen toast. Success confirms the step; a rejected
// action explains why, using the lab's own error-message map. This gives the technician
// immediate feedback at the point of action instead of only a quiet side-panel change
// (docs/UX.md: status after a semantic change, text + colour).
export function useActionToast(errorMessages: Record<string, string>) {
  const toast = useToast();

  return useCallback(
    (receipt: DispatchResult, successTitle: string, successDescription?: string) => {
      if (receipt.ok) {
        toast.show({ tone: "success", title: successTitle, description: successDescription });
      } else {
        toast.show({
          tone: "danger",
          title: "Can't do that yet",
          description: errorMessages[receipt.code] ?? receipt.code,
        });
      }
      return receipt;
    },
    [toast, errorMessages],
  );
}

// Fires one toast each time a fresh Check Result lands, so the pass / fail verdict is
// announced on screen and not only inside the result panel. The engine owns the verdict;
// this only reads result.canDeliver and the blocking findings it already produced.
export function useResultToast(result: WorkspaceView["result"]) {
  const toast = useToast();
  const seen = useRef<string | null>(null);

  useEffect(() => {
    if (!result) {
      seen.current = null;
      return;
    }
    const key = `${result.jobInstanceId}:${result.revision}:${result.canDeliver}`;
    if (seen.current === key) return;
    seen.current = key;

    if (result.canDeliver) {
      toast.show({ tone: "success", title: "Check passed", description: "Everything checks out. You can hand over." });
      return;
    }
    const blocking = result.findings.filter((f) => f.severity === "blocking").length;
    toast.show({
      tone: "danger",
      title: "Check failed",
      description: blocking > 0
        ? `${blocking} problem${blocking === 1 ? "" : "s"} to fix — see the findings below.`
        : "Not ready yet — see the findings below.",
    });
  }, [result, toast]);
}
