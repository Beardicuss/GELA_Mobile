import { NativeModules, Platform } from "react-native";

const WakeOnLan = NativeModules.WakeOnLan as {
  sendMagicPacket(macAddress: string): Promise<void>;
} | undefined;

export async function wakeComputer(macAddresses: string[] | undefined): Promise<number> {
  const addresses = [...new Set(macAddresses ?? [])];
  if (!addresses.length) {
    throw new Error("Connect to the PC once while it is awake so Gela can save its Wake-on-LAN address.");
  }
  if (Platform.OS !== "android" || !WakeOnLan) {
    throw new Error("Wake-on-LAN is unavailable in this app build.");
  }
  await Promise.all(addresses.map((address) => WakeOnLan.sendMagicPacket(address)));
  return addresses.length;
}
