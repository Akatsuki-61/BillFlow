"use client";

import { useCallback, useRef } from "react";

export function useWidgetDragReorder(cooldownMs = 170) {
  const lastSwapRef = useRef<{ pair: string; time: number }>({
    pair: "",
    time: 0,
  });

  return useCallback(
    (
      sourceId: string | null | undefined,
      targetId: string,
      onMove: (fromId: string, toId: string) => void,
      now = performance.now(),
    ) => {
      if (!sourceId || sourceId === targetId) return false;
      const pairKey = [sourceId, targetId].sort().join("::");
      if (
        lastSwapRef.current.pair === pairKey &&
        now - lastSwapRef.current.time < cooldownMs
      ) {
        return false;
      }
      lastSwapRef.current = { pair: pairKey, time: now };
      onMove(sourceId, targetId);
      return true;
    },
    [cooldownMs],
  );
}
