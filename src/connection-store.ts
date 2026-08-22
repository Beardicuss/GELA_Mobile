import * as SecureStore from "expo-secure-store";
import type { PairedComputer, RecognitionMode } from "./protocol";

const LEGACY_KEY = "gela.paired-computer.v1";
const COMPUTERS_KEY = "gela.paired-computers.v2";
const ACTIVE_COMPUTER_KEY = "gela.active-computer.v2";
const RECOGNITION_MODE_KEY = "gela.recognition-mode.v1";

const computerKey = (computer: PairedComputer) => computer.bridgeId ?? computer.deviceId;

export async function loadPairedComputers(): Promise<PairedComputer[]> {
  const value = await SecureStore.getItemAsync(COMPUTERS_KEY);
  if (!value) {
    const legacy = await SecureStore.getItemAsync(LEGACY_KEY);
    if (!legacy) return [];
    try {
      const computer = JSON.parse(legacy) as PairedComputer;
      await SecureStore.setItemAsync(COMPUTERS_KEY, JSON.stringify([computer]));
      await SecureStore.setItemAsync(ACTIVE_COMPUTER_KEY, computerKey(computer));
      return [computer];
    } catch {
      await SecureStore.deleteItemAsync(LEGACY_KEY);
      return [];
    }
  }
  try {
    const computers = JSON.parse(value) as PairedComputer[];
    return Array.isArray(computers) ? computers : [];
  } catch {
    await SecureStore.deleteItemAsync(COMPUTERS_KEY);
    return [];
  }
}

export async function loadPairedComputer(): Promise<PairedComputer | null> {
  const computers = await loadPairedComputers();
  if (!computers.length) return null;
  const activeKey = await SecureStore.getItemAsync(ACTIVE_COMPUTER_KEY);
  return computers.find((computer) => computerKey(computer) === activeKey) ?? computers[0];
}

export async function savePairedComputer(computer: PairedComputer): Promise<void> {
  const computers = await loadPairedComputers();
  const key = computerKey(computer);
  const updated = [computer, ...computers.filter((item) => computerKey(item) !== key)];
  await SecureStore.setItemAsync(COMPUTERS_KEY, JSON.stringify(updated));
  await SecureStore.setItemAsync(ACTIVE_COMPUTER_KEY, key);
}

export const selectPairedComputer = (computer: PairedComputer) =>
  SecureStore.setItemAsync(ACTIVE_COMPUTER_KEY, computerKey(computer));

export async function clearPairedComputer(computer: PairedComputer): Promise<void> {
  const key = computerKey(computer);
  const remaining = (await loadPairedComputers()).filter((item) => computerKey(item) !== key);
  await SecureStore.setItemAsync(COMPUTERS_KEY, JSON.stringify(remaining));
  if (remaining.length) {
    await SecureStore.setItemAsync(ACTIVE_COMPUTER_KEY, computerKey(remaining[0]));
  } else {
    await SecureStore.deleteItemAsync(ACTIVE_COMPUTER_KEY);
  }
}

export async function loadRecognitionMode(): Promise<RecognitionMode> {
  return (await SecureStore.getItemAsync(RECOGNITION_MODE_KEY)) === "android" ? "android" : "pc";
}

export const saveRecognitionMode = (mode: RecognitionMode) =>
  SecureStore.setItemAsync(RECOGNITION_MODE_KEY, mode);
