import { fetch as expoFetch } from "expo/fetch";
import { File, Paths } from "expo-file-system";
import * as Sharing from "expo-sharing";

import { PROTOCOL_VERSION } from "./protocol";
import type { PairedComputer, TransferFile, TransferFileList, TransferUploadResponse } from "./protocol";

export const MAX_TRANSFER_BYTES = 25 * 1024 * 1024;
const MAX_CLIPBOARD_CHARACTERS = 100_000;

async function jsonResponse<T>(response: Response): Promise<T> {
  const body = await response.json().catch(() => null) as T | { message?: string } | null;
  if (!response.ok) {
    throw new Error((body as { message?: string } | null)?.message ?? `PC returned HTTP ${response.status}`);
  }
  return body as T;
}

const authorization = (computer: PairedComputer) => ({ Authorization: `Bearer ${computer.accessToken}` });

export async function readPcClipboard(computer: PairedComputer): Promise<string> {
  const response = await fetch(`${computer.baseUrl}/v1/clipboard`, {
    headers: authorization(computer),
    signal: AbortSignal.timeout(6_000),
  });
  const result = await jsonResponse<{ text: string }>(response);
  return result.text;
}

export async function writePcClipboard(computer: PairedComputer, text: string): Promise<void> {
  if (text.length > MAX_CLIPBOARD_CHARACTERS) throw new Error("Clipboard text exceeds the 100,000 character limit.");
  const response = await fetch(`${computer.baseUrl}/v1/clipboard`, {
    method: "POST",
    headers: { "Content-Type": "application/json", ...authorization(computer) },
    body: JSON.stringify({ protocolVersion: PROTOCOL_VERSION, text }),
    signal: AbortSignal.timeout(8_000),
  });
  await jsonResponse(response);
}

export async function listPcOutbox(computer: PairedComputer): Promise<TransferFileList> {
  const response = await fetch(`${computer.baseUrl}/v1/files/outbox`, {
    headers: authorization(computer),
    signal: AbortSignal.timeout(8_000),
  });
  return jsonResponse<TransferFileList>(response);
}

export async function uploadToPc(
  computer: PairedComputer,
  uri: string,
  name: string,
  mimeType = "application/octet-stream",
): Promise<TransferUploadResponse> {
  const file = new File(uri);
  if (!file.exists) throw new Error("The selected file is no longer available.");
  if (file.size > MAX_TRANSFER_BYTES) throw new Error("The selected file exceeds the 25 MB limit.");
  const response = await expoFetch(`${computer.baseUrl}/v1/files/inbox`, {
    method: "POST",
    headers: {
      ...authorization(computer),
      "Content-Type": mimeType,
      "X-Gela-Protocol-Version": String(PROTOCOL_VERSION),
      "X-Gela-Filename": encodeURIComponent(name),
    },
    body: file,
    signal: AbortSignal.timeout(90_000),
  });
  return jsonResponse<TransferUploadResponse>(response);
}

function safeCacheFilename(name: string): string {
  const cleaned = name.replace(/[<>:"/\\|?*\x00-\x1f]/g, "_").replace(/^\.+/, "").slice(0, 160);
  return cleaned || "gela-transfer";
}

export async function downloadAndShareFromPc(computer: PairedComputer, item: TransferFile): Promise<void> {
  if (item.size > MAX_TRANSFER_BYTES) throw new Error("The PC file exceeds the 25 MB limit.");
  const response = await expoFetch(`${computer.baseUrl}/v1/files/outbox/${item.id}`, {
    headers: authorization(computer),
    signal: AbortSignal.timeout(90_000),
  });
  if (!response.ok) {
    await jsonResponse(response);
    return;
  }
  const bytes = await response.bytes();
  if (bytes.byteLength > MAX_TRANSFER_BYTES) throw new Error("The downloaded file exceeds the 25 MB limit.");
  const destination = new File(Paths.cache, `${Date.now()}-${safeCacheFilename(item.name)}`);
  destination.create({ overwrite: true, intermediates: true });
  destination.write(bytes);
  if (!(await Sharing.isAvailableAsync())) throw new Error("Android file sharing is unavailable on this device.");
  await Sharing.shareAsync(destination.uri, {
    dialogTitle: `Save or open ${item.name}`,
    mimeType: "application/octet-stream",
  });
}
