import { useEffect, useRef, useState } from "react";
import { AppState } from "react-native";

import { getBridgeStatus } from "./bridge-client";
import { connectToPairedComputer } from "./local-discovery";
import type { PairedComputer, StatusResponse } from "./protocol";

const POLL_INTERVAL_MS = 10_000;
const FAILURES_BEFORE_OFFLINE = 2;

export interface LiveStatusState {
  status: StatusResponse | null;
  reachable: boolean | null;
  lastCheckedAt: string | null;
  error: string | null;
}

export function useLiveStatus(
  computer: PairedComputer | null,
  onRediscovered?: (computer: PairedComputer) => void | Promise<void>,
): LiveStatusState {
  const [state, setState] = useState<LiveStatusState>({
    status: null,
    reachable: null,
    lastCheckedAt: null,
    error: null,
  });
  const failures = useRef(0);
  const generation = useRef(0);
  const rediscoveredCallback = useRef(onRediscovered);
  rediscoveredCallback.current = onRediscovered;

  useEffect(() => {
    generation.current += 1;
    const currentGeneration = generation.current;
    failures.current = 0;
    setState({ status: null, reachable: null, lastCheckedAt: null, error: null });
    if (!computer) return;

    let cancelled = false;
    let inFlight = false;

    const poll = async () => {
      if (cancelled || inFlight || AppState.currentState !== "active") return;
      inFlight = true;
      try {
        const status = await getBridgeStatus(computer);
        if (cancelled || generation.current !== currentGeneration) return;
        failures.current = 0;
        if (status.remoteBaseUrl && status.remoteBaseUrl !== computer.remoteBaseUrl) {
          await rediscoveredCallback.current?.({
            ...computer,
            remoteBaseUrl: status.remoteBaseUrl,
            localBaseUrl: computer.baseUrl.startsWith("http://") ? computer.baseUrl : computer.localBaseUrl,
          });
        }
        setState({ status, reachable: true, lastCheckedAt: new Date().toISOString(), error: null });
      } catch (error) {
        if (cancelled || generation.current !== currentGeneration) return;
        failures.current += 1;
        if (failures.current >= FAILURES_BEFORE_OFFLINE) {
          try {
            const refreshed = await connectToPairedComputer(computer);
            const status = await getBridgeStatus(refreshed);
            if (cancelled || generation.current !== currentGeneration) return;
            failures.current = 0;
            await rediscoveredCallback.current?.(refreshed);
            setState({ status, reachable: true, lastCheckedAt: new Date().toISOString(), error: null });
            return;
          } catch (rediscoveryError) {
            error = rediscoveryError;
          }
        }
        const message = error instanceof Error ? error.message : String(error);
        setState((previous) => ({
          ...previous,
          reachable: failures.current >= FAILURES_BEFORE_OFFLINE ? false : previous.reachable,
          lastCheckedAt: new Date().toISOString(),
          error: message,
        }));
      } finally {
        inFlight = false;
      }
    };

    void poll();
    const interval = setInterval(() => void poll(), POLL_INTERVAL_MS);
    const subscription = AppState.addEventListener("change", (nextState) => {
      if (nextState === "active") void poll();
    });
    return () => {
      cancelled = true;
      clearInterval(interval);
      subscription.remove();
    };
  }, [computer?.baseUrl, computer?.accessToken, computer?.bridgeId]);

  return state;
}
