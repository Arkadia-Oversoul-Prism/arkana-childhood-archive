"use client";

import { useCallback, useRef, useState } from "react";

/**
 * Collects link requests for a few milliseconds and asks the server for a batch.
 * Temporary Dropbox links are minted on demand, never cached in the browser
 * beyond this component's lifetime.
 */
export function useLinkBatcher() {
  const [links, setLinks] = useState<Record<string, string | null>>({});
  const linksRef = useRef<Record<string, string | null>>({});
  linksRef.current = links;

  const pending = useRef(new Map<string, (value: string | null) => void>());
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const flush = useCallback(async () => {
    timer.current = null;
    const entries = [...pending.current.entries()];
    pending.current.clear();
    if (entries.length === 0) return;

    const batch = entries.slice(0, 40);
    const overflow = entries.slice(40);
    for (const [path, resolve] of overflow) pending.current.set(path, resolve);

    try {
      const response = await fetch("/api/media/link", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ paths: batch.map(([path]) => path) }),
      });
      const data = (await response.json().catch(() => ({}))) as { links?: Record<string, string | null> };
      if (!response.ok) throw new Error("links failed");
      const map = data.links ?? {};
      setLinks((previous) => ({ ...previous, ...map }));
      for (const [path, resolve] of batch) resolve(map[path] ?? null);
    } catch {
      for (const [, resolve] of batch) resolve(null);
    }

    if (pending.current.size > 0 && !timer.current) {
      timer.current = setTimeout(flush, 20);
    }
  }, []);

  const request = useCallback(
    (path: string): Promise<string | null> => {
      const known = linksRef.current[path];
      if (known !== undefined) return Promise.resolve(known);
      return new Promise((resolve) => {
        pending.current.set(path, resolve);
        if (!timer.current) timer.current = setTimeout(flush, 40);
      });
    },
    [flush],
  );

  return { links, request };
}

export type LinkBatcher = ReturnType<typeof useLinkBatcher>;
