import * as Crypto from "expo-crypto";
import * as Network from "expo-network";
import { NativeModules, Platform } from "react-native";

import { checkBridgeConnection, requestDiscoveryVerification } from "./bridge-client";
import type { DiscoveredComputer, PairedComputer } from "./protocol";

const LocalDiscovery = NativeModules.WakeOnLan as {
  discoverGela(timeoutMillis: number): Promise<DiscoveredComputer[]>;
} | undefined;

function explainConnectionError(error: unknown): string {
  const message = error instanceof Error ? error.message : String(error);
  const normalized = message.toLowerCase();
  if (normalized.includes("noroutetohost") || normalized.includes("host unreachable")) {
    return "The saved network address is no longer reachable.";
  }
  if (normalized.includes("401") || normalized.includes("authentication")) {
    return "The saved mobile authorization was rejected; pair this PC again.";
  }
  if (normalized.includes("timeout") || normalized.includes("abort")) {
    return "The PC did not answer in time; it may be sleeping, offline, or blocked by a firewall.";
  }
  if (normalized.includes("fetch failed") || normalized.includes("network request failed")) {
    return "The phone cannot reach Gela; check the saved network routes, Wi-Fi isolation, Tailscale, and the Windows firewall.";
  }
  return message;
}

export async function rediscoverPairedComputer(computer: PairedComputer): Promise<PairedComputer> {
  if (!computer.bridgeId) {
    throw new Error("This saved connection predates automatic discovery. Pair with the PC once more.");
  }
  if (Platform.OS !== "android" || !LocalDiscovery) {
    throw new Error("Automatic PC discovery is unavailable in this app build.");
  }
  const discovered = await LocalDiscovery.discoverGela(1_500);
  const match = discovered.find((candidate) => candidate.bridgeId === computer.bridgeId);
  if (!match) {
    throw new Error("Saved PC was not found. Confirm that both devices use the same local network and Gela is running.");
  }
  const localBaseUrl = `http://${match.address}:${match.port}`;
  const relocated = { ...computer, baseUrl: localBaseUrl, localBaseUrl };
  await verifyRelocatedBridge(relocated);
  return checkBridgeConnection(relocated);
}

async function verifyRelocatedBridge(computer: PairedComputer): Promise<void> {
  if (!computer.bridgeId) throw new Error("Saved bridge identity is unavailable.");
  const nonce = Array.from(Crypto.getRandomBytes(16), (byte) => byte.toString(16).padStart(2, "0")).join("");
  const localAddress = await Network.getIpAddressAsync();
  const verification = await requestDiscoveryVerification(computer.baseUrl, computer.deviceId, nonce);
  if (
    verification.protocolVersion !== 1
    || verification.bridgeId !== computer.bridgeId
    || verification.clientAddress !== localAddress
    || !Array.isArray(verification.proofs)
    || verification.proofs.length > 2
  ) {
    throw new Error("The rediscovered PC could not prove the saved secure link.");
  }
  const tokenHash = await Crypto.digestStringAsync(Crypto.CryptoDigestAlgorithm.SHA256, computer.accessToken);
  const expected = await Crypto.digestStringAsync(
    Crypto.CryptoDigestAlgorithm.SHA256,
    `${nonce}:${tokenHash}:${localAddress}`,
  );
  if (!verification.proofs.some((proof) => constantTimeEqual(proof, expected))) {
    throw new Error("The rediscovered PC could not prove the saved secure link.");
  }
}

function constantTimeEqual(left: string, right: string): boolean {
  if (!/^[0-9a-f]{64}$/.test(left) || !/^[0-9a-f]{64}$/.test(right)) return false;
  let difference = 0;
  for (let index = 0; index < left.length; index += 1) {
    difference |= left.charCodeAt(index) ^ right.charCodeAt(index);
  }
  return difference === 0;
}

export async function connectToPairedComputer(computer: PairedComputer): Promise<PairedComputer> {
  const endpoints = [computer.baseUrl, computer.localBaseUrl, computer.remoteBaseUrl]
    .filter((value): value is string => !!value)
    .filter((value, index, values) => values.indexOf(value) === index);
  let originalError: unknown = new Error("No saved endpoint is available.");
  for (const endpoint of endpoints) {
    try {
      return await checkBridgeConnection({ ...computer, baseUrl: endpoint });
    } catch (error) {
      originalError = error;
    }
  }
  try {
    return await rediscoverPairedComputer(computer);
  } catch (discoveryError) {
    if (!computer.bridgeId) throw discoveryError;
    throw new Error(
      `${explainConnectionError(originalError)} Saved private endpoint and automatic local rediscovery also failed: ${explainConnectionError(discoveryError)}`,
    );
  }
}
