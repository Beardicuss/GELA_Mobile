import * as LocalAuthentication from "expo-local-authentication";
import { translateText } from "./localization";

export type LocalAuthenticationAvailability = {
  available: boolean;
  label: string;
};

export async function getLocalAuthenticationAvailability(): Promise<LocalAuthenticationAvailability> {
  const [hardware, enrolled, level] = await Promise.all([
    LocalAuthentication.hasHardwareAsync(),
    LocalAuthentication.isEnrolledAsync(),
    LocalAuthentication.getEnrolledLevelAsync(),
  ]);
  if (!hardware) return { available: false, label: "Biometric hardware is unavailable" };
  if (!enrolled) return { available: false, label: "No fingerprint or face is enrolled" };
  const label = level === LocalAuthentication.SecurityLevel.BIOMETRIC_STRONG
    ? "Strong biometric protection ready"
    : "Biometric protection ready";
  return { available: true, label };
}

export async function authenticateSensitiveAction(promptMessage: string): Promise<boolean> {
  const availability = await getLocalAuthenticationAvailability();
  if (!availability.available) throw new Error(availability.label);
  const result = await LocalAuthentication.authenticateAsync({
    promptMessage: translateText(promptMessage) ?? promptMessage,
    cancelLabel: translateText("Cancel"),
    fallbackLabel: translateText("Biometric required"),
    disableDeviceFallback: true,
    biometricsSecurityLevel: "strong",
  });
  return result.success;
}
