export const PROTOCOL_VERSION = 1 as const;

export interface PairedComputer {
  baseUrl: string;
  localBaseUrl?: string;
  remoteBaseUrl?: string;
  computerName: string;
  deviceId: string;
  accessToken: string;
  bridgeId?: string;
  wakeMacAddresses?: string[];
}

export interface BridgeInfo {
  protocolVersion: number;
  service: "gela-pc-bridge";
  computerName: string;
  pairingRequired: boolean;
  bridgeId?: string;
}

export interface PairResponse {
  protocolVersion: number;
  computerName: string;
  deviceId: string;
  accessToken: string;
  bridgeId?: string;
  wakeMacAddresses?: string[];
  remoteBaseUrl?: string;
}

export interface StatusResponse {
  protocolVersion: number;
  bridgeId?: string;
  wakeMacAddresses?: string[];
  remoteBaseUrl?: string;
  screenSharing?: ScreenSharingStatus;
  gela?: GelaRuntimeStatus;
}

export interface ScreenSharingStatus {
  authorized: boolean;
  expires_at?: string;
  remaining_seconds: number;
  remote_only: boolean;
}

export interface GelaRuntimeStatus {
  status?: string;
  microphone?: string;
  microphone_state?: string;
  models?: string;
  catalog?: string;
  last_wake?: string;
  last_command?: string;
  last_execution?: string;
  updated_at?: string;
}

export interface CommandResponse {
  requestId: string;
  status: "executed" | "not-understood" | "rejected" | "failed";
  transcript: string;
  matchedCommand?: string;
  message: string;
}

export interface AudioRecognitionResponse {
  requestId: string;
  transcript: string;
  confidence: number;
  alternatives: string[];
}

export type RecognitionMode = "pc" | "android";

export interface DiscoveredComputer {
  bridgeId: string;
  computerName: string;
  address: string;
  port: number;
}

export interface TransferFile {
  id: string;
  name: string;
  size: number;
  modifiedAt: string;
}

export interface TransferFileList {
  files: TransferFile[];
  maximumFileBytes: number;
}

export interface TransferUploadResponse {
  name: string;
  size: number;
  message: string;
}

export interface PairedDevice {
  deviceId: string;
  name: string;
  createdAt?: string;
  lastSeenAt?: string;
  rotatedAt?: string;
  current: boolean;
}

export interface PairedDeviceList {
  devices: PairedDevice[];
  currentDeviceId: string;
}

export interface TokenRotationResponse {
  deviceId: string;
  accessToken: string;
  confirmationWindowSeconds: number;
}

export interface DeviceRevocationResponse {
  message: string;
  revokedDeviceId: string;
  revokedCurrentDevice: boolean;
}

export interface SecurityAuditEvent {
  id: string;
  type: "device-paired" | "token-rotated" | "token-confirmed" | "device-revoked";
  timestamp: string;
  actorDeviceId: string;
  targetDeviceId?: string;
}

export interface SecurityAuditResponse {
  events: SecurityAuditEvent[];
}

export interface DiscoveryVerificationResponse {
  protocolVersion: number;
  bridgeId: string;
  clientAddress: string;
  proofs: string[];
}
