"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { createFhevmInstance } from "./internal/fhevm";
import { FhevmInstance } from "./fhevmTypes";

export const useFhevm = (parameters: {
  provider: any;
  chainId: number | undefined;
  initialMockChains?: Readonly<Record<number, string>>;
  enabled?: boolean;
}) => {
  const { provider, chainId, initialMockChains, enabled } = parameters;
  const [instance, setInstance] = useState<FhevmInstance | undefined>(undefined);
  const [status, setStatus] = useState<string>("idle");
  const [error, setError] = useState<unknown | undefined>(undefined);
  const abortRef = useRef<AbortController | undefined>(undefined);

  const canCreate = useMemo(() => Boolean(provider && chainId && enabled), [provider, chainId, enabled]);

  const create = useCallback(() => {
    if (!canCreate) return;
    abortRef.current?.abort();
    abortRef.current = new AbortController();
    const signal = abortRef.current.signal;
    setStatus("creating");
    setError(undefined);

    createFhevmInstance({
      provider,
      mockChains: initialMockChains as Record<number, string> | undefined,
      signal,
      onStatusChange: (s) => setStatus(s),
    })
      .then((i) => {
        setInstance(i);
      })
      .catch((e) => setError(e));
  }, [canCreate, provider, initialMockChains]);

  useEffect(() => {
    if (!canCreate) return;
    create();
    return () => abortRef.current?.abort();
  }, [create, canCreate]);

  return { instance, status, error } as const;
};



