import { PROTOCOL_VERSION } from "./protocol";
import type {
  AudioRecognitionResponse,
  BridgeInfo,
  CommandResponse,
  PairResponse,
  PairedDeviceList,
  PairedComputer,
  DeviceRevocationResponse,
  DiscoveryVerificationResponse,
  SecurityAuditResponse,
  ScreenSharingStatus,
  StatusResponse,
  TokenRotationResponse,
} from "./protocol";

const TIMEOUT_MS = 6_000;

export function normalizeBaseUrl(value: string): string {
  const trimmed = value.trim().replace(/\/+$/, "");
  const url = new URL(/^https?:\/\//i.test(trimmed) ? trimmed : `http://${trimmed}`);
  if (!url.port && url.protocol === "http:") url.port = "8765";
  return url.toString().replace(/\/$/, "");
}

async function request<T>(url: string, init?: RequestInit, timeoutMs = TIMEOUT_MS): Promise<T> {
  const response = await fetch(url, {
    ...init,
    signal: AbortSignal.timeout(timeoutMs),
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
  return {
    baseUrl,
    localBaseUrl: baseUrl.startsWith("http://") ? baseUrl : undefined,
    remoteBaseUrl: result.remoteBaseUrl ?? (baseUrl.startsWith("https://") ? baseUrl : undefined),
    computerName: result.computerName,
    deviceId: result.deviceId,
    accessToken: result.accessToken,
    bridgeId: result.bridgeId,
    wakeMacAddresses: result.wakeMacAddresses,
  };
}

export async function checkBridgeConnection(computer: PairedComputer): Promise<PairedComputer> {
  const status = await getBridgeStatus(computer);
  return {
    ...computer,
    bridgeId: status.bridgeId ?? computer.bridgeId,
    wakeMacAddresses: status.wakeMacAddresses ?? computer.wakeMacAddresses,
    remoteBaseUrl: status.remoteBaseUrl ?? computer.remoteBaseUrl,
    localBaseUrl: computer.baseUrl.startsWith("http://") ? computer.baseUrl : computer.localBaseUrl,
  };
}

export async function getBridgeStatus(computer: PairedComputer): Promise<StatusResponse> {
  return request<StatusResponse>(`${computer.baseUrl}/v1/status`, {
    headers: { Authorization: `Bearer ${computer.accessToken}` },
  });
}

export async function setScreenPermission(
  computer: PairedComputer,
  action: "grant" | "revoke",
): Promise<ScreenSharingStatus> {
  const privateBaseUrl = computer.remoteBaseUrl ?? (computer.baseUrl.startsWith("https://") ? computer.baseUrl : undefined);
  if (!privateBaseUrl) throw new Error("Gela's private HTTPS address is not available.");
  const result = await request<{ screenSharing: ScreenSharingStatus }>(`${privateBaseUrl}/v1/screen/permission`, {
    method: "POST",
    headers: { Authorization: `Bearer ${computer.accessToken}` },
    body: JSON.stringify({ protocolVersion: PROTOCOL_VERSION, action }),
  });
  return result.screenSharing;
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

export async function recognizePcAudio(
  computer: PairedComputer,
  audio: ArrayBuffer,
  sampleRate: number,
  channels: number,
): Promise<AudioRecognitionResponse> {
  return request<AudioRecognitionResponse>(`${computer.baseUrl}/v1/recognition/audio`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${computer.accessToken}`,
      "Content-Type": "application/octet-stream",
      "X-Gela-Protocol-Version": String(PROTOCOL_VERSION),
      "X-Gela-Request-Id": `${Date.now()}-${Math.random().toString(16).slice(2)}`,
      "X-Gela-Sample-Rate": String(sampleRate),
      "X-Gela-Channels": String(channels),
    },
    body: audio,
  }, 25_000);
}

export async function listPairedDevices(computer: PairedComputer): Promise<PairedDeviceList> {
  return request<PairedDeviceList>(`${computer.baseUrl}/v1/devices`, {
    headers: { Authorization: `Bearer ${computer.accessToken}` },
  });
}

export async function loadSecurityAudit(computer: PairedComputer): Promise<SecurityAuditResponse> {
  return request<SecurityAuditResponse>(`${computer.baseUrl}/v1/security/audit`, {
    headers: { Authorization: `Bearer ${computer.accessToken}` },
  });
}

export async function rotateAccessToken(computer: PairedComputer): Promise<TokenRotationResponse> {
  return request<TokenRotationResponse>(`${computer.baseUrl}/v1/token/rotate`, {
    method: "POST",
    headers: { Authorization: `Bearer ${computer.accessToken}` },
    body: JSON.stringify({ protocolVersion: PROTOCOL_VERSION }),
  });
}

export async function confirmAccessToken(computer: PairedComputer): Promise<void> {
  await request<{ message: string }>(`${computer.baseUrl}/v1/token/confirm`, {
    method: "POST",
    headers: { Authorization: `Bearer ${computer.accessToken}` },
    body: JSON.stringify({ protocolVersion: PROTOCOL_VERSION }),
  });
}

export async function revokePairedDevice(
  computer: PairedComputer,
  deviceId: string,
): Promise<DeviceRevocationResponse> {
  if (!/^[0-9a-f]{32}$/.test(deviceId)) throw new Error("Invalid paired device identifier.");
  return request<DeviceRevocationResponse>(`${computer.baseUrl}/v1/devices/${deviceId}/revoke`, {
    method: "POST",
    headers: { Authorization: `Bearer ${computer.accessToken}` },
    body: JSON.stringify({ protocolVersion: PROTOCOL_VERSION }),
  });
}

export async function requestDiscoveryVerification(
  baseUrl: string,
  deviceId: string,
  nonce: string,
): Promise<DiscoveryVerificationResponse> {
  if (!/^[0-9a-f]{32}$/.test(deviceId) || !/^[0-9a-f]{32}$/.test(nonce)) {
    throw new Error("Invalid discovery verification request.");
  }
  return request<DiscoveryVerificationResponse>(
    `${normalizeBaseUrl(baseUrl)}/v1/discovery/verify?deviceId=${encodeURIComponent(deviceId)}&nonce=${encodeURIComponent(nonce)}`,
  );
}
