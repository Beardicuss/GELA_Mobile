import AsyncStorage from "@react-native-async-storage/async-storage";

const NOTIFICATION_PREFERENCES_KEY = "gela.notification-preferences.v1";

export interface NotificationPreferences {
  connection: boolean;
  attention: boolean;
  execution: boolean;
}

export const DEFAULT_NOTIFICATION_PREFERENCES: NotificationPreferences = {
  connection: false,
  attention: false,
  execution: false,
};

export async function loadNotificationPreferences(): Promise<NotificationPreferences> {
  const raw = await AsyncStorage.getItem(NOTIFICATION_PREFERENCES_KEY);
  if (!raw) return { ...DEFAULT_NOTIFICATION_PREFERENCES };
  try {
    const value = JSON.parse(raw) as Partial<NotificationPreferences>;
    return {
      connection: value.connection === true,
      attention: value.attention === true,
      execution: value.execution === true,
    };
  } catch {
    await AsyncStorage.removeItem(NOTIFICATION_PREFERENCES_KEY);
    return { ...DEFAULT_NOTIFICATION_PREFERENCES };
  }
}

export async function saveNotificationPreferences(preferences: NotificationPreferences): Promise<void> {
  await AsyncStorage.setItem(NOTIFICATION_PREFERENCES_KEY, JSON.stringify(preferences));
}
