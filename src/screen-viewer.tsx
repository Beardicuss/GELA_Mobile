import { useEffect, useRef, useState } from "react";
import * as ScreenOrientation from "expo-screen-orientation";
import {
  ActivityIndicator,
  Image,
  Modal,
  Pressable,
  SafeAreaView,
  StyleSheet,
  View,
} from "react-native";

import type { PairedComputer, ScreenSharingStatus } from "./protocol";
import { cardinal as c } from "./theme";
import { LocalizedText as Text, translateText } from "./localization";

const FRAME_INTERVAL_MS = 650;

export function ScreenViewer({
  computer,
  permission,
  visible,
  onClose,
  onRequestPermission,
}: {
  computer: PairedComputer;
  permission?: ScreenSharingStatus;
  visible: boolean;
  onClose: () => void;
  onRequestPermission: (action: "grant" | "revoke") => Promise<ScreenSharingStatus>;
}) {
  const [frame, setFrame] = useState(0);
  const [frameUri, setFrameUri] = useState<string | null>(null);
  const [paused, setPaused] = useState(false);
  const [allScreens, setAllScreens] = useState(false);
  const [loaded, setLoaded] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [permissionOverride, setPermissionOverride] = useState<ScreenSharingStatus | undefined>();
  const [permissionBusy, setPermissionBusy] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const remoteBaseUrl = computer.remoteBaseUrl ?? (computer.baseUrl.startsWith("https://") ? computer.baseUrl : undefined);

  useEffect(() => {
    if (!visible) return;
    void ScreenOrientation.lockAsync(ScreenOrientation.OrientationLock.LANDSCAPE);
    return () => {
      void ScreenOrientation.lockAsync(ScreenOrientation.OrientationLock.PORTRAIT_UP);
    };
  }, [visible]);

  const scheduleNext = (delay = FRAME_INTERVAL_MS) => {
    if (timer.current) clearTimeout(timer.current);
    if (!paused && visible) timer.current = setTimeout(() => setFrame((value) => value + 1), delay);
  };

  useEffect(() => {
    if (visible) {
      setFrame((value) => value + 1);
      setPaused(false);
      setLoaded(false);
      setFrameUri(null);
      setError(null);
      setPermissionOverride(undefined);
    }
    return () => {
      if (timer.current) clearTimeout(timer.current);
    };
  }, [visible]);

  useEffect(() => {
    if (!paused && visible && loaded) scheduleNext(50);
    if (paused && timer.current) clearTimeout(timer.current);
  }, [paused]);

  const effectivePermission = permissionOverride ?? permission;
  const ready = !!remoteBaseUrl && !!effectivePermission?.authorized;
  const frameEndpoint = remoteBaseUrl
    ? `${remoteBaseUrl}/v1/screen/frame?width=1280&height=720&quality=58&screens=${allScreens ? "all" : "primary"}&frame=${frame}`
    : "";

  useEffect(() => {
    if (!visible || !ready || !frameEndpoint) return;
    let cancelled = false;
    setLoaded(false);
    setError(null);
    void (async () => {
      try {
        const response = await fetch(frameEndpoint, {
          cache: "no-store",
          headers: { Authorization: `Bearer ${computer.accessToken}` },
        });
        if (!response.ok) {
          const detail = await response.json().catch(() => null) as { message?: string } | null;
          throw new Error(detail?.message ?? `PC returned HTTP ${response.status}`);
        }
        const blob = await response.blob();
        const dataUri = await new Promise<string>((resolve, reject) => {
          const reader = new FileReader();
          reader.onerror = () => reject(new Error("The encrypted PC screen frame could not be decoded."));
          reader.onload = () => resolve(String(reader.result));
          reader.readAsDataURL(blob);
        });
        if (!cancelled) setFrameUri(dataUri);
      } catch (frameError) {
        if (!cancelled) {
          setError(frameError instanceof Error ? frameError.message : String(frameError));
          scheduleNext(2_000);
        }
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [visible, ready, frameEndpoint, computer.accessToken]);

  return (
    <Modal animationType="fade" onRequestClose={onClose} statusBarTranslucent visible={visible}>
      <SafeAreaView style={styles.safe}>
        <View style={styles.header}>
          <View>
            <Text style={styles.kicker}>PRIVATE HTTPS / VIEW ONLY</Text>
            <Text style={styles.title}>{computer.computerName}</Text>
          </View>
          <Pressable accessibilityLabel={translateText("Close screen viewer")} onPress={onClose} style={styles.closeButton}>
            <Text style={styles.closeText}>CLOSE ×</Text>
          </Pressable>
        </View>

        <View style={styles.viewport}>
          {ready ? (
            <>
              {!loaded && !error && <ActivityIndicator color={c.crimsonSoft} size="large" style={styles.centered} />}
              {!!frameUri && <Image
                accessibilityLabel={translateText("Live view of the paired PC screen")}
                onError={() => {
                  setError("The encrypted PC screen frame could not be loaded.");
                  scheduleNext(2_000);
                }}
                onLoad={() => {
                  setLoaded(true);
                  setError(null);
                  scheduleNext();
                }}
                resizeMode="contain"
                source={{ uri: frameUri }}
                style={styles.screen}
              />}
            </>
          ) : (
            <View style={styles.messageBox}>
              <Text style={styles.messageTitle}>SCREEN LINK NOT READY</Text>
              <Text style={styles.message}>
                {!remoteBaseUrl
                  ? "Configure Gela’s private HTTPS address on the PC first."
                  : "Authorize 15 minutes of view-only screen access from this phone."}
              </Text>
              {!!remoteBaseUrl && (
                <Pressable
                  disabled={permissionBusy}
                  onPress={async () => {
                    setPermissionBusy(true);
                    setError(null);
                    try {
                      setPermissionOverride(await onRequestPermission("grant"));
                      setFrame((value) => value + 1);
                    } catch (requestError) {
                      setError(requestError instanceof Error ? requestError.message : String(requestError));
                    } finally {
                      setPermissionBusy(false);
                    }
                  }}
                  style={styles.authorizeButton}
                >
                  <Text style={styles.controlText}>{permissionBusy ? "AUTHORIZING…" : "AUTHORIZE WITH BIOMETRICS"}</Text>
                </Pressable>
              )}
            </View>
          )}
          {error && <Text style={styles.error}>{error}</Text>}
        </View>

        <Pressable
          disabled={!ready}
          onPress={() => {
            setAllScreens((value) => !value);
            setFrameUri(null);
            setFrame((value) => value + 1);
          }}
          style={styles.screenModeButton}
        >
          <Text style={styles.controlText}>{allScreens ? "SHOW PRIMARY SCREEN" : "SHOW ALL SCREENS"}</Text>
        </Pressable>
        <View style={styles.controls}>
          <Pressable disabled={!ready} onPress={() => setPaused((value) => !value)} style={styles.controlButton}>
            <Text style={styles.controlText}>{paused ? "RESUME" : "PAUSE"}</Text>
          </Pressable>
          <Pressable disabled={!ready} onPress={() => setFrame((value) => value + 1)} style={styles.controlButton}>
            <Text style={styles.controlText}>REFRESH</Text>
          </Pressable>
          <Pressable
            disabled={!ready || permissionBusy}
            onPress={async () => {
              setPermissionBusy(true);
              try {
                setPermissionOverride(await onRequestPermission("revoke"));
                setLoaded(false);
              } catch (requestError) {
                setError(requestError instanceof Error ? requestError.message : String(requestError));
              } finally {
                setPermissionBusy(false);
              }
            }}
            style={styles.controlButton}
          >
            <Text style={styles.controlText}>STOP SHARING</Text>
          </Pressable>
        </View>
        <Text style={styles.notice}>VIEW ONLY  /  NO TOUCH, KEYBOARD, OR MOUSE CONTROL  /  PERMISSION EXPIRES AUTOMATICALLY</Text>
      </SafeAreaView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: "#050505" },
  header: { position: "absolute", zIndex: 3, top: 0, left: 0, right: 0, flexDirection: "row", justifyContent: "space-between", alignItems: "center", paddingHorizontal: 12, paddingVertical: 7, borderBottomWidth: 1, borderColor: c.crimsonDim, backgroundColor: "#050505dd" },
  kicker: { color: c.crimsonSoft, fontFamily: c.mono, fontSize: 9, letterSpacing: 1.8 },
  title: { color: c.text, fontFamily: c.display, fontSize: 18, marginTop: 2 },
  closeButton: { borderWidth: 1, borderColor: c.crimsonDim, paddingHorizontal: 13, paddingVertical: 8 },
  closeText: { color: c.crimsonSoft, fontFamily: c.mono, fontSize: 10, letterSpacing: 1.4 },
  viewport: { position: "absolute", top: 0, right: 0, bottom: 0, left: 0, backgroundColor: "#000", alignItems: "center", justifyContent: "center", overflow: "hidden" },
  screen: { width: "100%", height: "100%" },
  centered: { position: "absolute", zIndex: 2 },
  messageBox: { maxWidth: 420, padding: 24, alignItems: "center" },
  messageTitle: { color: c.crimsonSoft, fontFamily: c.mono, fontSize: 12, letterSpacing: 1.8, marginBottom: 12 },
  message: { color: c.textMuted, fontFamily: c.tactical, fontSize: 16, lineHeight: 24, textAlign: "center" },
  authorizeButton: { borderWidth: 1, borderColor: c.crimsonDim, paddingHorizontal: 18, paddingVertical: 13, marginTop: 18 },
  screenModeButton: { position: "absolute", zIndex: 3, left: 8, bottom: 50, width: 190, borderWidth: 1, borderColor: c.crimsonDim, padding: 8, alignItems: "center", backgroundColor: "#050505dd" },
  error: { position: "absolute", bottom: 14, color: c.danger, backgroundColor: "#160909dd", padding: 10, fontFamily: c.tactical, fontSize: 13 },
  controls: { position: "absolute", zIndex: 3, left: 8, right: 8, bottom: 7, flexDirection: "row", gap: 8 },
  controlButton: { flex: 1, borderWidth: 1, borderColor: c.crimsonDim, padding: 9, alignItems: "center", backgroundColor: "#050505dd" },
  controlText: { color: c.crimsonSoft, fontFamily: c.mono, fontSize: 11, letterSpacing: 1.4 },
  notice: { display: "none" },
});
