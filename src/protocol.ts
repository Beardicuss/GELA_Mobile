export const PROTOCOL_VERSION = 1 as const;

export interface PairedComputer {
  baseUrl: string;
  computerName: string;
  deviceId: string;
  accessToken: string;
}

export interface BridgeInfo {
  protocolVersion: number;
  service: "gela-pc-bridge";
  computerName: string;
  pairingRequired: boolean;
}

export interface PairResponse {
  protocolVersion: number;
  computerName: string;
  deviceId: string;
  accessToken: string;
}

export interface CommandResponse {
  requestId: string;
  status: "executed" | "not-understood" | "rejected" | "failed";
  transcript: string;
  matchedCommand?: string;
  message: string;
}
