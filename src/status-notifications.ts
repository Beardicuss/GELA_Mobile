import * as Notifications from "expo-notifications";
import { Platform } from "react-native";
import { translateText } from "./localization";

const STATUS_CHANNEL_ID = "gela-status";

Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldPlaySound: false,
    shouldSetBadge: false,
    shouldShowBanner: true,
    shouldShowList: true,
  }),
});

async function ensureChannel(): Promise<void> {
  if (Platform.OS !== "android") return;
  await Notifications.setNotificationChannelAsync(STATUS_CHANNEL_ID, {
    name: translateText("Gela status alerts") ?? "Gela status alerts",
    description: translateText("Opt-in connection and Gela health changes detected while Gela Mobile is open."),
    importance: Notifications.AndroidImportance.DEFAULT,
    vibrationPattern: [0, 180],
    lightColor: "#C8392B",
  });
}

export async function requestStatusNotificationPermission(): Promise<boolean> {
  await ensureChannel();
  const current = await Notifications.getPermissionsAsync();
  if (current.status === "granted") return true;
  const requested = await Notifications.requestPermissionsAsync();
  return requested.status === "granted";
}

export async function presentStatusNotification(title: string, body: string): Promise<void> {
  await ensureChannel();
  const permission = await Notifications.getPermissionsAsync();
  if (permission.status !== "granted") return;
  await Notifications.scheduleNotificationAsync({
    content: {
      title: translateText(title) ?? title,
      body: translateText(body) ?? body,
      color: "#C8392B",
    },
    trigger: Platform.OS === "android"
      ? {
          type: Notifications.SchedulableTriggerInputTypes.TIME_INTERVAL,
          seconds: 1,
          channelId: STATUS_CHANNEL_ID,
        }
      : null,
  });
}
