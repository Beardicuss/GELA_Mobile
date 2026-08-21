import { PROTOCOL_VERSION } from "./protocol";
import type { BridgeInfo, CommandResponse, PairResponse, PairedComputer } from "./protocol";

const TIMEOUT_MS = 6_000;

export function normalizeBaseUrl(value: string): string {
  const trimmed = value.trim().replace(/\/+$/, "");
  const url = new URL(/^https?:\/\//i.test(trimmed) ? trimmed : `http://${trimmed}`);
  if (!url.port) url.port = "8765";
  return url.toString().replace(/\/$/, "");
}

async function request<T>(url: string, init?: RequestInit): Promise<T> {
  const response = await fetch(url, {
    ...init,
    signal: AbortSignal.timeout(TIMEOUT_MS),
    headers: { "Content-Type": "application/json", ...init?.headers },
  });
  const body = (await response.json().catch(() => null)) as T | { message?: string } | null;
  if (!response.ok) {
    throw new Error((body as { message?: string } | null)?.message ?? `PC returned HTTP ${response.status}`);
  }
  return body as T;
}

export async function inspectBridge(address: string) {
  const baseUrl = normalizeBaseUrl(address);
  const info = await request<BridgeInfo>(`${baseUrl}/v1/info`);
  if (info.service !== "gela-pc-bridge" || info.protocolVersion !== PROTOCOL_VERSION) {
    throw new Error("This PC is running an incompatible Gela bridge.");
  }
  return { baseUrl, info };
}

export async function pairWithBridge(address: string, pairingCode: string): Promise<PairedComputer> {
  const { baseUrl } = await inspectBridge(address);
  const result = await request<PairResponse>(`${baseUrl}/v1/pair`, {
    method: "POST",
    body: JSON.stringify({ protocolVersion: PROTOCOL_VERSION, pairingCode: pairingCode.trim() }),
  });
  return { baseUrl, computerName: result.computerName, deviceId: result.deviceId, accessToken: result.accessToken };
}

export async function checkBridgeConnection(computer: PairedComputer): Promise<void> {
  await request(`${computer.baseUrl}/v1/status`, {
    headers: { Authorization: `Bearer ${computer.accessToken}` },
  });
}

export async function sendTextCommand(computer: PairedComputer, transcript: string): Promise<CommandResponse> {
  return request<CommandResponse>(`${computer.baseUrl}/v1/commands/text`, {
    method: "POST",
    headers: { Authorization: `Bearer ${computer.accessToken}` },
    body: JSON.stringify({
      protocolVersion: PROTOCOL_VERSION,
      requestId: `${Date.now()}-${Math.random().toString(16).slice(2)}`,
      transcript: transcript.trim(),
      language: "ka",
    }),
  });
}
