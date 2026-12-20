"use client";

import { useEffect, useRef } from "react";
import { trackMetaEvent } from "@/lib/meta-pixel";

export function MetaTrack({
  eventName,
  params,
  eventId,
  enabled = true,
}: {
  eventName: string;
  params?: Record<string, unknown>;
  eventId?: string;
  enabled?: boolean;
}) {
  const firedKey = useRef<string | null>(null);
  const paramsKey = JSON.stringify(params ?? {});

  useEffect(() => {
    if (!enabled) return;

    const key = `${eventName}:${eventId ?? ""}:${paramsKey}`;
    if (firedKey.current === key) return;
    firedKey.current = key;

    trackMetaEvent(
      eventName,
      params,
      eventId ? { eventID: eventId } : undefined,
    );
  }, [enabled, eventId, eventName, params, paramsKey]);

  return null;
}
