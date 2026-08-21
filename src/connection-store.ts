import * as SecureStore from "expo-secure-store";
import type { PairedComputer } from "./protocol";

const KEY = "gela.paired-computer.v1";

export async function loadPairedComputer(): Promise<PairedComputer | null> {
  const value = await SecureStore.getItemAsync(KEY);
  if (!value) return null;
  try {
    return JSON.parse(value) as PairedComputer;
  } catch {
    await SecureStore.deleteItemAsync(KEY);
    return null;
  }
}

export const savePairedComputer = (computer: PairedComputer) =>
  SecureStore.setItemAsync(KEY, JSON.stringify(computer));

export const clearPairedComputer = () => SecureStore.deleteItemAsync(KEY);
