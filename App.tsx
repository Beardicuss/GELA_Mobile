import { StatusBar } from "expo-status-bar";
import * as Clipboard from "expo-clipboard";
import * as DocumentPicker from "expo-document-picker";
import * as ImagePicker from "expo-image-picker";
import { useEffect, useRef, useState } from "react";
import {
  ActivityIndicator,
  Image,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  SafeAreaView,
  ScrollView,
  StyleSheet,
  View,
} from "react-native";

import {
  confirmAccessToken,
  listPairedDevices,
  loadSecurityAudit,
  pairWithBridge,
  recognizePcAudio,
  revokePairedDevice,
  rotateAccessToken,
  setScreenPermission,
  sendTextCommand,
} from "./src/bridge-client";
import {
  addHistoryEntry,
  addRoutine,
  addStatusEvent,
  clearHistory,
  clearStatusEvents,
  isFavourite,
  loadActivity,
  parseRoutineCommands,
  removeRoutine,
  toggleFavourite,
  validateRoutine,
} from "./src/activity-store";
import type { ActivityData, CommandRoutine, CommandSource } from "./src/activity-store";
import {
  clearPairedComputer,
  loadPairedComputer,
  loadPairedComputers,
  loadRecognitionMode,
  savePairedComputer,
  saveRecognitionMode,
  selectPairedComputer,
} from "./src/connection-store";
import { connectToPairedComputer } from "./src/local-discovery";
import {
  DEFAULT_NOTIFICATION_PREFERENCES,
  loadNotificationPreferences,
  saveNotificationPreferences,
} from "./src/notification-store";
import type { NotificationPreferences } from "./src/notification-store";
import type {
  CommandResponse,
  PairedComputer,
  PairedDevice,
  RecognitionMode,
  SecurityAuditEvent,
  TransferFile,
} from "./src/protocol";
import {
  authenticateSensitiveAction,
  getLocalAuthenticationAvailability,
} from "./src/local-authentication";
import { presentStatusNotification, requestStatusNotificationPermission } from "./src/status-notifications";
import { cardinal as c } from "./src/theme";
import { ScreenViewer } from "./src/screen-viewer";
import {
  LocalizedText as Text,
  LocalizedTextInput as TextInput,
  formatDateTime,
  formatDecimal,
  loadAppLanguage,
  localizedAlert,
  saveAppLanguage,
  setCurrentLanguage,
  t,
  translateText,
} from "./src/localization";
import type { AppLanguage } from "./src/localization";
import {
  downloadAndShareFromPc,
  listPcOutbox,
  readPcClipboard,
  uploadToPc,
  writePcClipboard,
} from "./src/transfer-client";
import { useLiveStatus } from "./src/use-live-status";
import type { LiveStatusState } from "./src/use-live-status";
import { usePcPushToTalk } from "./src/use-pc-push-to-talk";
import { usePushToTalk } from "./src/use-push-to-talk";
import { wakeComputer } from "./src/wake-on-lan";

const GRID = Array.from({ length: 14 }, (_, index) => index);
const POWER_COMMANDS: Record<string, string> = {
  "გამორთე კომპიუტერი": "Shut down the PC in five seconds?",
  "დაარესტარტე კომპიუტერი": "Restart the PC in five seconds?",
  "დაიძინე": "Put the PC into standby now?",
  "დაი ძინე": "Put the PC into standby now?",
};
const ROUTINE_BLOCKED_COMMANDS = new Set([
  "გაიღვიძე",
  ...Object.keys(POWER_COMMANDS),
]);
type AppView = "command" | "activity" | "computers" | "security";
const computerIdentity = (computer: PairedComputer) => computer.bridgeId ?? computer.deviceId;
const Alert = { alert: localizedAlert };

export default function App() {
  const [computer, setComputer] = useState<PairedComputer | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [address, setAddress] = useState("");
  const [code, setCode] = useState("");
  const [command, setCommand] = useState("");
  const [result, setResult] = useState<CommandResponse | null>(null);
  const [online, setOnline] = useState(false);
  const [recognitionMode, setRecognitionMode] = useState<RecognitionMode>("pc");
  const [computers, setComputers] = useState<PairedComputer[]>([]);
  const [view, setView] = useState<AppView>("command");
  const [addingComputer, setAddingComputer] = useState(false);
  const [screenViewerVisible, setScreenViewerVisible] = useState(false);
  const [appLanguage, setAppLanguage] = useState<AppLanguage>("en");
  const [lastConnectionError, setLastConnectionError] = useState<string | null>(null);
  const [lastConnectedAt, setLastConnectedAt] = useState<string | null>(null);
  const [activity, setActivity] = useState<ActivityData>({ history: [], favourites: [], routines: [], statusEvents: [] });
  const [notificationPreferences, setNotificationPreferences] = useState<NotificationPreferences>(DEFAULT_NOTIFICATION_PREFERENCES);
  const previousReachable = useRef<boolean | null>(null);
  const previousAttentionStatus = useRef<string | null>(null);
  const previousExecution = useRef<string | null>(null);

  const recordCommand = async (
    transcript: string,
    source: CommandSource,
    response: CommandResponse,
    computerName = computer?.computerName ?? "UNKNOWN PC",
  ) => {
    try {
      setActivity(await addHistoryEntry(transcript, computerName, source, response));
    } catch (error) {
      console.warn("Could not save local Gela activity", error);
    }
  };

  const wakeAndReconnect = async (target: PairedComputer, source?: CommandSource) => {
    setBusy(true);
    try {
      const adapterCount = await wakeComputer(target.wakeMacAddresses);
      if (source) {
        await recordCommand("გაიღვიძე", source, {
          requestId: `wake-${Date.now()}`,
          status: "executed",
          transcript: "გაიღვიძე",
          message: `Wake-on-LAN signal sent to ${adapterCount} saved adapter${adapterCount === 1 ? "" : "s"}.`,
        }, target.computerName);
      }
      for (let attempt = 0; attempt < 10; attempt += 1) {
        await new Promise((resolve) => setTimeout(resolve, 2_000));
        try {
          const refreshed = await connectToPairedComputer(target);
          await savePairedComputer(refreshed);
          setComputers(await loadPairedComputers());
          if (computer && computerIdentity(computer) === computerIdentity(target)) {
            setComputer(refreshed);
            setOnline(true);
            setLastConnectedAt(new Date().toISOString());
            setLastConnectionError(null);
          }
          Alert.alert("PC is awake", `${target.computerName} resumed and Gela reconnected automatically.`);
          return;
        } catch {
          // The PC and its network adapter need a few seconds to resume.
        }
      }
      Alert.alert("Wake signal sent", `Wake-on-LAN was sent to ${target.computerName}. It has not reconnected yet.`);
    } catch (error) {
      Alert.alert("Could not wake PC", error instanceof Error ? error.message : String(error));
    } finally {
      setBusy(false);
    }
  };

  const transmitTranscript = async (transcript: string, source: CommandSource = "voice") => {
    if (!computer || !transcript.trim()) return;
    setBusy(true);
    setResult(null);
    try {
      const response = await sendTextCommand(computer, transcript.trim());
      setResult(response);
      await recordCommand(transcript, source, response, computer.computerName);
      if (response.status === "not-understood") setCommand(transcript.trim());
      setOnline(true);
    } catch (error) {
      setOnline(false);
      const message = error instanceof Error ? error.message : String(error);
      const failedResponse: CommandResponse = {
        requestId: `local-${Date.now()}`,
        status: "failed",
        transcript: transcript.trim(),
        message,
      };
      setResult(failedResponse);
      await recordCommand(transcript, source, failedResponse, computer.computerName);
      Alert.alert("Command failed", message);
    } finally {
      setBusy(false);
    }
  };
  const submitTranscript = async (transcript: string, source: CommandSource = "voice") => {
    const normalized = transcript.trim().replace(/^გელა[\s,!.?]+/u, "").trim();
    if (normalized === "გაიღვიძე") {
      if (!computer) return;
      await wakeAndReconnect(computer, source);
      return;
    }
    const confirmation = POWER_COMMANDS[normalized];
    if (!confirmation) {
      await transmitTranscript(transcript, source);
      return;
    }
    Alert.alert("Confirm power command", confirmation, [
      { text: "Cancel", style: "cancel" },
      {
        text: "Confirm",
        style: "destructive",
        onPress: async () => {
          try {
            if (await authenticateSensitiveAction("Authorize PC power command")) {
              await transmitTranscript(transcript, source);
            }
          } catch (error) {
            Alert.alert("Biometric confirmation required", error instanceof Error ? error.message : String(error));
          }
        },
      },
    ]);
  };
  const submitPcAudio = async ({ data, sampleRate, channels }: {
    data: ArrayBuffer; sampleRate: number; channels: number;
  }) => {
    if (!computer) throw new Error("No saved PC is available.");
    setBusy(true);
    let transcript = "";
    try {
      const recognized = await recognizePcAudio(computer, data, sampleRate, channels);
      transcript = recognized.transcript.trim();
      if (!transcript) throw new Error("Gela could not recognize speech in that recording.");
      setOnline(true);
    } catch (error) {
      setOnline(false);
      throw error;
    } finally {
      setBusy(false);
    }
    await submitTranscript(transcript);
    return transcript;
  };
  const androidVoice = usePushToTalk(submitTranscript);
  const pcVoice = usePcPushToTalk(submitPcAudio);
  const voice = recognitionMode === "pc" && online ? pcVoice : androidVoice;

  useEffect(() => {
    void (async () => {
      const [saved, savedComputers, savedRecognitionMode, savedActivity, savedNotificationPreferences, savedLanguage] = await Promise.all([
        loadPairedComputer(),
        loadPairedComputers(),
        loadRecognitionMode(),
        loadActivity(),
        loadNotificationPreferences(),
        loadAppLanguage(),
      ]);
      setAppLanguage(savedLanguage);
      setActivity(savedActivity);
      setNotificationPreferences(savedNotificationPreferences);
      setRecognitionMode(savedRecognitionMode);
      setComputers(savedComputers);
      setComputer(saved);
      if (saved) {
        try {
          const refreshed = await connectToPairedComputer(saved);
          await savePairedComputer(refreshed);
          setComputer(refreshed);
          setComputers(await loadPairedComputers());
          setLastConnectedAt(new Date().toISOString());
          setLastConnectionError(null);
          setOnline(true);
        } catch (error) {
          setLastConnectionError(error instanceof Error ? error.message : String(error));
          setOnline(false);
        }
      }
      setLoading(false);
    })();
  }, []);

  const liveStatus = useLiveStatus(computer, async (refreshed) => {
    await savePairedComputer(refreshed);
    setComputer(refreshed);
    setComputers(await loadPairedComputers());
  });

  useEffect(() => {
    previousReachable.current = null;
    previousAttentionStatus.current = null;
    previousExecution.current = null;
  }, [computer ? computerIdentity(computer) : null]);

  const recordStatusChange = async (kind: "connection" | "attention" | "execution", title: string, message: string) => {
    try {
      setActivity(await addStatusEvent(kind, title, message));
    } catch (error) {
      console.warn("Could not save Gela status activity", error);
    }
  };

  useEffect(() => {
    if (liveStatus.reachable === null || !computer) return;
    setOnline(liveStatus.reachable);
    const previous = previousReachable.current;
    previousReachable.current = liveStatus.reachable;
    if (previous === null || previous === liveStatus.reachable) return;
    const title = liveStatus.reachable ? "PC connection restored" : "PC connection lost";
    const message = liveStatus.reachable
      ? `${computer.computerName} is reachable again.`
      : `${computer.computerName} did not answer two consecutive health checks.`;
    void recordStatusChange("connection", title, message);
    if (notificationPreferences.connection) void presentStatusNotification(title, message);
  }, [liveStatus.reachable, computer ? computerIdentity(computer) : null, notificationPreferences.connection]);

  useEffect(() => {
    const next = liveStatus.status?.gela?.status;
    if (!next || !computer) return;
    const previous = previousAttentionStatus.current;
    previousAttentionStatus.current = next;
    if (previous === null || previous === next) return;
    const attentionStates = new Set(["error", "paused", "recovering_audio"]);
    if (!attentionStates.has(next) && !attentionStates.has(previous)) return;
    const recovered = attentionStates.has(previous) && !attentionStates.has(next);
    const title = recovered ? "Gela returned to normal" : "Gela needs attention";
    const message = recovered
      ? `${computer.computerName} is now ${next.replaceAll("_", " ")}.`
      : `${computer.computerName} entered ${next.replaceAll("_", " ")} state.`;
    void recordStatusChange("attention", title, message);
    if (notificationPreferences.attention) void presentStatusNotification(title, message);
  }, [liveStatus.status?.gela?.status, computer ? computerIdentity(computer) : null, notificationPreferences.attention]);

  useEffect(() => {
    const next = liveStatus.status?.gela?.last_execution;
    if (!next || next === "None yet" || !computer) return;
    const previous = previousExecution.current;
    previousExecution.current = next;
    if (previous === null || previous === next) return;
    void recordStatusChange("execution", "PC activity completed", next);
    if (notificationPreferences.execution) {
      void presentStatusNotification("Gela PC activity", `${computer.computerName} completed an action.`);
    }
  }, [liveStatus.status?.gela?.last_execution, computer ? computerIdentity(computer) : null, notificationPreferences.execution]);

  const reconnect = async () => {
    if (!computer) return;
    setBusy(true);
    try {
      const refreshed = await connectToPairedComputer(computer);
      await savePairedComputer(refreshed);
      setComputer(refreshed);
      setComputers(await loadPairedComputers());
      setLastConnectedAt(new Date().toISOString());
      setLastConnectionError(null);
      setOnline(true);
    } catch (error) {
      setOnline(false);
      const message = error instanceof Error ? error.message : String(error);
      setLastConnectionError(message);
      Alert.alert("PC is unavailable", message);
    } finally {
      setBusy(false);
    }
  };

  const pair = async () => {
    setBusy(true);
    try {
      const paired = await pairWithBridge(address, code);
      await savePairedComputer(paired);
      setComputer(paired);
      setComputers(await loadPairedComputers());
      setOnline(true);
      setLastConnectedAt(new Date().toISOString());
      setLastConnectionError(null);
      setAddingComputer(false);
      setView("command");
      setCode("");
    } catch (error) {
      Alert.alert("Could not connect", error instanceof Error ? error.message : String(error));
    } finally {
      setBusy(false);
    }
  };

  const send = async () => {
    const nextCommand = command.trim();
    if (!nextCommand) return;
    setCommand("");
    await submitTranscript(nextCommand, "text");
  };

  const repeatCommand = async (transcript: string, source: CommandSource = "repeat") => {
    setView("command");
    await submitTranscript(transcript, source);
  };

  const changeFavourite = async (transcript: string) => {
    setActivity(await toggleFavourite(transcript));
  };

  const createRoutine = async (name: string, commandLines: string) => {
    const commands = parseRoutineCommands(commandLines);
    const error = validateRoutine(name, commands, ROUTINE_BLOCKED_COMMANDS);
    if (error) throw new Error(error);
    setActivity(await addRoutine(name, commands));
  };

  const deleteRoutine = (routine: CommandRoutine) => {
    Alert.alert("Delete routine", `Remove “${routine.name}”?`, [
      { text: "Cancel", style: "cancel" },
      { text: "Delete", style: "destructive", onPress: async () => setActivity(await removeRoutine(routine.id)) },
    ]);
  };

  const runRoutine = async (routine: CommandRoutine) => {
    if (!computer || !online || busy) return;
    const validationError = validateRoutine(routine.name, routine.commands, ROUTINE_BLOCKED_COMMANDS);
    if (validationError) {
      Alert.alert("Routine blocked", validationError);
      return;
    }
    setBusy(true);
    setResult(null);
    try {
      for (let index = 0; index < routine.commands.length; index += 1) {
        const transcript = routine.commands[index];
        let response: CommandResponse;
        try {
          response = await sendTextCommand(computer, transcript);
        } catch (error) {
          const message = error instanceof Error ? error.message : String(error);
          await recordCommand(transcript, "routine", {
            requestId: `local-${Date.now()}`,
            status: "failed",
            transcript,
            message,
          }, computer.computerName);
          throw error;
        }
        await recordCommand(transcript, "routine", response, computer.computerName);
        setResult(response);
        if (response.status !== "executed") {
          throw new Error(`Routine stopped at command ${index + 1}: ${response.message}`);
        }
      }
      Alert.alert("Routine complete", `Executed ${routine.commands.length} commands in “${routine.name}”.`);
    } catch (error) {
      Alert.alert("Routine stopped", error instanceof Error ? error.message : String(error));
    } finally {
      setBusy(false);
    }
  };

  const confirmClearHistory = () => {
    Alert.alert("Clear command history", "Favourites and routines will be kept.", [
      { text: "Cancel", style: "cancel" },
      { text: "Clear", style: "destructive", onPress: async () => setActivity(await clearHistory()) },
    ]);
  };

  const changeNotificationPreference = async (key: keyof NotificationPreferences) => {
    const enabled = !notificationPreferences[key];
    if (enabled) {
      const granted = await requestStatusNotificationPermission();
      if (!granted) {
        Alert.alert("Notifications not enabled", "Allow Gela notifications in Android settings, then try again.");
        return;
      }
    }
    const next = { ...notificationPreferences, [key]: enabled };
    setNotificationPreferences(next);
    await saveNotificationPreferences(next);
  };

  const confirmClearStatusEvents = () => {
    Alert.alert("Clear status events", "Command history, favourites, and routines will be kept.", [
      { text: "Cancel", style: "cancel" },
      { text: "Clear", style: "destructive", onPress: async () => setActivity(await clearStatusEvents()) },
    ]);
  };

  const toggleRecognitionMode = async () => {
    const nextMode: RecognitionMode = recognitionMode === "pc" ? "android" : "pc";
    setRecognitionMode(nextMode);
    await saveRecognitionMode(nextMode);
  };

  const removeSavedComputer = async (target: PairedComputer) => {
    await clearPairedComputer(target);
    const remaining = await loadPairedComputers();
    const removedActive = computer ? computerIdentity(target) === computerIdentity(computer) : false;
    const next = removedActive ? remaining[0] ?? null : computer;
    if (next) await selectPairedComputer(next);
    setComputers(remaining);
    setComputer(next);
    if (removedActive) setOnline(false);
    setResult(null);
  };

  const confirmForgetComputer = (target: PairedComputer) => {
    Alert.alert("Forget saved PC", `Remove ${target.computerName} and its mobile credentials?`, [
      { text: "Cancel", style: "cancel" },
      { text: "Forget", style: "destructive", onPress: () => void removeSavedComputer(target) },
    ]);
  };

  const chooseComputer = async (selected: PairedComputer) => {
    await selectPairedComputer(selected);
    setComputer(selected);
    setOnline(false);
    setResult(null);
    setView("command");
    setBusy(true);
    try {
      const refreshed = await connectToPairedComputer(selected);
      await savePairedComputer(refreshed);
      setComputer(refreshed);
      setComputers(await loadPairedComputers());
      setOnline(true);
      setLastConnectedAt(new Date().toISOString());
      setLastConnectionError(null);
    } catch (error) {
      setLastConnectionError(error instanceof Error ? error.message : String(error));
    } finally {
      setBusy(false);
    }
  };

  const wakeSavedComputer = (target: PairedComputer) => wakeAndReconnect(target);

  const changeAppLanguage = async (language: AppLanguage) => {
    setCurrentLanguage(language);
    setAppLanguage(language);
    try {
      await saveAppLanguage(language);
    } catch (error) {
      console.warn("Could not save interface language", error);
    }
  };

  if (loading) {
    return (
      <SafeAreaView style={styles.loading}>
        <StatusBar style="light" />
        <ActivityIndicator color={c.crimsonSoft} />
        <Text style={styles.boot}>INITIALIZING GELA LINK</Text>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.safe}>
      <StatusBar style="light" />
      <GridBackground />
      <KeyboardAvoidingView style={styles.flex} behavior={Platform.OS === "ios" ? "padding" : undefined}>
        <ScrollView contentContainerStyle={styles.page} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
          <Header
            computer={computer}
            active={busy || voice.listening}
            language={appLanguage}
            onLanguageChange={(language) => void changeAppLanguage(language)}
            online={online}
            view={view}
          />
          {view === "computers" ? (
            <>
              <ComputersPanel
                activeComputer={computer}
                busy={busy}
                computers={computers}
                lastConnectedAt={lastConnectedAt}
                lastError={lastConnectionError}
                onAdd={() => setAddingComputer((value) => !value)}
                onForget={confirmForgetComputer}
                onSelect={chooseComputer}
                onViewScreen={() => setScreenViewerVisible(true)}
                onWake={wakeSavedComputer}
                online={online}
              />
              {addingComputer && (
                <PairPanel address={address} busy={busy} code={code} onAddressChange={setAddress} onCodeChange={setCode} onPair={pair} />
              )}
            </>
          ) : view === "security" && computer ? (
            <SecurityPanel
              computer={computer}
              onComputerUpdated={async (updated) => {
                await savePairedComputer(updated);
                setComputer(updated);
                setComputers(await loadPairedComputers());
              }}
              onCurrentDeviceRevoked={async () => {
                await removeSavedComputer(computer);
                setView("computers");
              }}
            />
          ) : view === "activity" ? (
            <ActivityPanel
              activity={activity}
              busy={busy}
              computer={computer}
              onClearHistory={confirmClearHistory}
              onCreateRoutine={createRoutine}
              onClearStatusEvents={confirmClearStatusEvents}
              onDeleteRoutine={deleteRoutine}
              onNotificationPreferenceChange={changeNotificationPreference}
              onRepeat={repeatCommand}
              onRunRoutine={runRoutine}
              onToggleFavourite={changeFavourite}
              liveStatus={liveStatus}
              notificationPreferences={notificationPreferences}
              online={online}
            />
          ) : computer ? (
            <CommandPanel
              busy={busy}
              command={command}
              computer={computer}
              onCommandChange={setCommand}
              onForget={() => confirmForgetComputer(computer)}
              onReconnect={reconnect}
              onWake={() => void wakeAndReconnect(computer)}
              onRecognitionModeChange={toggleRecognitionMode}
              onSend={send}
              online={online}
              recognitionMode={recognitionMode}
              result={result}
              voice={voice}
            />
          ) : (
            <PairPanel address={address} busy={busy} code={code} onAddressChange={setAddress} onCodeChange={setCode} onPair={pair} />
          )}
          {(computer || computers.length > 0) && <BottomNavigation active={view} onChange={setView} />}
          <Text style={styles.footer}>SOFTCURSE SYSTEMS  /  LOCAL COMMAND CHANNEL</Text>
        </ScrollView>
      </KeyboardAvoidingView>
      {computer && (
        <ScreenViewer
          computer={computer}
          onClose={() => setScreenViewerVisible(false)}
          onRequestPermission={async (action) => {
            if (action === "grant") {
              const authorized = await authenticateSensitiveAction("Authorize remote PC screen viewing");
              if (!authorized) throw new Error("Biometric authorization was cancelled.");
            }
            return setScreenPermission(computer, action);
          }}
          permission={liveStatus.status?.screenSharing}
          visible={screenViewerVisible}
        />
      )}
    </SafeAreaView>
  );
}

function Header({ computer, active, language, onLanguageChange, online, view }: {
  computer: PairedComputer | null;
  active: boolean;
  language: AppLanguage;
  onLanguageChange: (language: AppLanguage) => void;
  online: boolean;
  view: AppView;
}) {
  return (
    <View style={styles.header}>
      <View style={styles.brandRow}>
        <View style={styles.logoFrame}>
          <Image source={require("./assets/icon.png")} style={styles.logo} />
        </View>
        <View style={styles.brandCopy}>
          <Text style={styles.brand}>GELA</Text>
          <Text style={styles.brandSub}>MOBILE COMMAND UNIT</Text>
        </View>
        <StatusPill connected={online} active={active} />
      </View>
      <View style={styles.languageRow}>
        <Text style={styles.languageLabel}>{t("interfaceLanguage")}</Text>
        {(["en", "ka"] as AppLanguage[]).map((item) => (
          <Pressable
            accessibilityRole="button"
            accessibilityState={{ selected: language === item }}
            key={item}
            onPress={() => onLanguageChange(item)}
            style={[styles.languageButton, language === item && styles.languageButtonActive]}
          >
            <Text style={[styles.languageButtonText, language === item && styles.languageButtonTextActive]}>
              {item === "en" ? "EN" : "KA"}
            </Text>
          </Pressable>
        ))}
      </View>
      <View style={styles.headerLine}><View style={styles.headerLineHot} /></View>
      <Text style={styles.eyebrow}>{view === "computers" ? "◆ COMPUTER DIRECTORY / SECURE DEVICES" : view === "security" ? "◆ SECURITY CONTROL / PAIRED DEVICES" : view === "activity" ? "◆ LOCAL ACTIVITY / PRIVATE DEVICE LOG" : computer ? `◆ REMOTE CONTROL / ${online ? "ONLINE" : "SAVED PC OFFLINE"}` : "◆ SECURE PAIRING PROTOCOL"}</Text>
      <Text style={styles.title}>{view === "computers" ? "Your computers" : view === "security" ? "Link security" : view === "activity" ? "Activity & routines" : computer ? "Command your PC" : "Connect to Gela"}</Text>
      <Text style={styles.subtitle}>
        {view === "computers"
          ? "Switch computers, inspect connection details, or wake an offline PC."
          : view === "security"
          ? "Protect high-risk actions, rotate this phone’s token, and revoke devices paired with the active PC."
          : view === "activity"
          ? "Repeat recent commands, save favourites, or run bounded routines. Activity stays on this phone."
          : computer
          ? `Tap or type only the command—no “გელა” wake word required. Commands route directly to ${computer.computerName}.`
          : "Enter the network address and temporary code displayed by Gela on Windows."}
      </Text>
    </View>
  );
}

function StatusPill({ connected, active }: { connected: boolean; active: boolean }) {
  const label = connected ? (active ? "ACTIVE" : "LINKED") : "OFFLINE";
  return (
    <View style={[styles.statusPill, connected && styles.statusLinked, active && styles.statusActive]}>
      <View style={[styles.statusDot, connected && styles.dotLinked, active && styles.dotActive]} />
      <Text style={[styles.statusText, connected && styles.statusTextLinked, active && styles.statusTextActive]}>{label}</Text>
    </View>
  );
}

function PairPanel({ address, busy, code, onAddressChange, onCodeChange, onPair }: {
  address: string; busy: boolean; code: string; onAddressChange: (value: string) => void;
  onCodeChange: (value: string) => void; onPair: () => void;
}) {
  return (
    <Panel number="01" title="PAIRING TERMINAL">
      <View style={styles.steps}>
        <Step number="01" text="Start the mobile bridge on your PC." />
        <Step number="02" text="Keep both devices on the same Wi-Fi." />
        <Step number="03" text="Enter the one-time credentials below." />
      </View>
      <FieldLabel>PC NETWORK ADDRESS</FieldLabel>
      <TextInput
        accessibilityLabel="PC network address"
        autoCapitalize="none"
        autoCorrect={false}
        editable={!busy}
        keyboardType="url"
        onChangeText={onAddressChange}
        placeholder="192.168.1.20:8765"
        placeholderTextColor={c.textGhost}
        style={styles.input}
        value={address}
      />
      <Text style={styles.hint}>LOCAL IPv4 ADDRESS : PORT</Text>
      <FieldLabel>ONE-TIME ACCESS CODE</FieldLabel>
      <TextInput
        accessibilityLabel="Six digit pairing code"
        editable={!busy}
        keyboardType="number-pad"
        maxLength={6}
        onChangeText={(value) => onCodeChange(value.replace(/\D/g, ""))}
        placeholder="— — — — — —"
        placeholderTextColor={c.textGhost}
        secureTextEntry
        style={[styles.input, styles.codeInput]}
        value={code}
      />
      <Text style={styles.hint}>AUTHORIZATION EXPIRES AFTER FIVE MINUTES</Text>
      <PrimaryButton busy={busy} disabled={!address.trim() || code.length !== 6} label="ESTABLISH SECURE LINK" onPress={onPair} />
      <View style={styles.securityNote}>
        <Text style={styles.securityGlyph}>◇</Text>
        <Text style={styles.securityText}>Commands remain on your local network. Your access token is stored securely on this device.</Text>
      </View>
    </Panel>
  );
}

function ComputersPanel({
  activeComputer,
  busy,
  computers,
  lastConnectedAt,
  lastError,
  onAdd,
  onForget,
  onSelect,
  onViewScreen,
  onWake,
  online,
}: {
  activeComputer: PairedComputer | null;
  busy: boolean;
  computers: PairedComputer[];
  lastConnectedAt: string | null;
  lastError: string | null;
  onAdd: () => void;
  onForget: (computer: PairedComputer) => void;
  onSelect: (computer: PairedComputer) => void;
  onViewScreen: () => void;
  onWake: (computer: PairedComputer) => void;
  online: boolean;
}) {
  return (
    <Panel number="02" title="SAVED COMPUTER DIRECTORY">
      {computers.length ? computers.map((item) => {
        const active = !!activeComputer && computerIdentity(item) === computerIdentity(activeComputer);
        return (
          <View key={computerIdentity(item)} style={[styles.computerCard, active && styles.computerCardActive]}>
            <Pressable disabled={busy} onPress={() => void onSelect(item)} style={({ pressed }) => [styles.computerMain, pressed && styles.pressed]}>
              <View style={styles.flex}>
                <Text style={styles.micro}>{active ? "ACTIVE NODE" : "SAVED NODE"}</Text>
                <Text style={styles.computerName}>{item.computerName}</Text>
                <Text style={styles.computerAddress}>{item.baseUrl.replace(/^https?:\/\//, "")}</Text>
              </View>
              <Text style={[styles.computerStatus, active && online && styles.computerStatusOnline]}>
                {active ? online ? "ONLINE" : "OFFLINE" : "SELECT"}
              </Text>
            </Pressable>
            <View style={styles.computerActions}>
              <Pressable disabled={busy} onPress={() => void onWake(item)} style={styles.miniAction}>
                <Text style={styles.miniActionText}>WAKE</Text>
              </Pressable>
              <Pressable disabled={busy} onPress={() => onForget(item)} style={styles.miniAction}>
                <Text style={styles.miniActionDanger}>FORGET</Text>
              </Pressable>
            </View>
          </View>
        );
      }) : <Text style={styles.emptyState}>NO SAVED COMPUTERS</Text>}

      {activeComputer && (
        <View style={styles.diagnostics}>
          <Text style={styles.readoutTitle}>CONNECTION DIAGNOSTICS</Text>
          <DiagnosticLine label="STATUS" value={online ? "ONLINE" : "OFFLINE"} />
          <DiagnosticLine label="ADDRESS" value={activeComputer.baseUrl.replace(/^https?:\/\//, "")} />
          <DiagnosticLine label="ACTIVE ROUTE" value={activeComputer.baseUrl.startsWith("https://") ? "PRIVATE HTTPS" : "LOCAL WI-FI"} />
          <DiagnosticLine label="REMOTE ACCESS" value={activeComputer.remoteBaseUrl ? "READY" : "SET UP ON PC"} />
          <DiagnosticLine label="AUTO DISCOVERY" value={activeComputer.bridgeId ? "READY" : "PAIR ONCE TO ENABLE"} />
          <DiagnosticLine label="WAKE-ON-LAN" value={activeComputer.wakeMacAddresses?.length ? "READY" : "ADDRESS NOT SAVED"} />
          <DiagnosticLine label="LAST CONNECTED" value={lastConnectedAt ? formatDateTime(lastConnectedAt) : "NOT IN THIS SESSION"} />
          {lastError && <Text style={styles.diagnosticError}>LAST ERROR  /  {lastError}</Text>}
        </View>
      )}
      {activeComputer && <PrimaryButton busy={false} disabled={false} label="VIEW PC SCREEN" onPress={onViewScreen} />}
      <PrimaryButton busy={busy} disabled={false} label="ADD ANOTHER COMPUTER" onPress={onAdd} />
    </Panel>
  );
}

function DiagnosticLine({ label, value }: { label: string; value: string }) {
  return (
    <View style={styles.diagnosticLine}>
      <Text style={styles.diagnosticLabel}>{label}</Text>
      <Text numberOfLines={1} style={styles.diagnosticValue}>{value}</Text>
    </View>
  );
}

function SecurityPanel({
  computer,
  onComputerUpdated,
  onCurrentDeviceRevoked,
}: {
  computer: PairedComputer;
  onComputerUpdated: (computer: PairedComputer) => Promise<void>;
  onCurrentDeviceRevoked: () => Promise<void>;
}) {
  const [devices, setDevices] = useState<PairedDevice[]>([]);
  const [events, setEvents] = useState<SecurityAuditEvent[]>([]);
  const [loadingSecurity, setLoadingSecurity] = useState(true);
  const [securityBusy, setSecurityBusy] = useState(false);
  const [authenticationLabel, setAuthenticationLabel] = useState("CHECKING DEVICE SECURITY");

  const refreshSecurity = async () => {
    setLoadingSecurity(true);
    try {
      const [deviceList, audit, availability] = await Promise.all([
        listPairedDevices(computer),
        loadSecurityAudit(computer),
        getLocalAuthenticationAvailability(),
      ]);
      setDevices(deviceList.devices);
      setEvents(audit.events);
      setAuthenticationLabel(availability.label.toUpperCase());
    } catch (error) {
      Alert.alert("Security data unavailable", error instanceof Error ? error.message : String(error));
    } finally {
      setLoadingSecurity(false);
    }
  };

  useEffect(() => {
    void refreshSecurity();
  }, [computer.baseUrl, computer.accessToken]);

  const authorize = async (message: string) => {
    try {
      return await authenticateSensitiveAction(message);
    } catch (error) {
      Alert.alert("Biometric confirmation required", error instanceof Error ? error.message : String(error));
      return false;
    }
  };

  const rotateToken = async () => {
    if (!(await authorize("Rotate Gela access token"))) return;
    setSecurityBusy(true);
    try {
      const rotation = await rotateAccessToken(computer);
      const updated = { ...computer, accessToken: rotation.accessToken };
      await onComputerUpdated(updated);
      try {
        await confirmAccessToken(updated);
        Alert.alert("Token rotated", "This phone now uses a new access token. The previous token is no longer accepted.");
      } catch {
        Alert.alert(
          "Token rotated",
          `The new token is saved. The old token will expire automatically within ${Math.ceil(rotation.confirmationWindowSeconds / 60)} minutes.`,
        );
      }
    } catch (error) {
      Alert.alert("Could not rotate token", error instanceof Error ? error.message : String(error));
    } finally {
      setSecurityBusy(false);
    }
  };

  const revokeDevice = async (device: PairedDevice) => {
    if (!(await authorize(`Revoke ${device.name}`))) return;
    setSecurityBusy(true);
    try {
      const result = await revokePairedDevice(computer, device.deviceId);
      if (result.revokedCurrentDevice) {
        await onCurrentDeviceRevoked();
        return;
      }
      await refreshSecurity();
    } catch (error) {
      Alert.alert("Could not revoke device", error instanceof Error ? error.message : String(error));
    } finally {
      setSecurityBusy(false);
    }
  };

  const confirmRevoke = (device: PairedDevice) => {
    const message = device.current
      ? "Revoke this phone? You will need a new one-time code from the PC to pair it again."
      : `Revoke ${device.name}? Its saved token will stop working immediately.`;
    Alert.alert("Revoke paired device", message, [
      { text: "Cancel", style: "cancel" },
      { text: "Revoke", style: "destructive", onPress: () => void revokeDevice(device) },
    ]);
  };

  return (
    <View style={styles.activityStack}>
      <Panel number="06" title="BIOMETRIC SECURITY">
        <View style={styles.securityStatusRow}>
          <Text style={styles.securityGlyph}>◇</Text>
          <View style={styles.flex}>
            <Text style={styles.readoutTitle}>LOCAL CONFIRMATION</Text>
            <Text style={styles.sectionCopy}>{authenticationLabel}</Text>
          </View>
        </View>
        <Text style={styles.sectionCopy}>Power commands, token rotation, and device revocation require local biometric confirmation on this phone.</Text>
        <PrimaryButton busy={securityBusy} disabled={loadingSecurity} label="ROTATE THIS PHONE TOKEN" onPress={() => void rotateToken()} />
      </Panel>

      <Panel number="07" title="PAIRED MOBILE DEVICES">
        {loadingSecurity ? <ActivityIndicator color={c.crimsonSoft} /> : devices.length ? devices.map((device) => (
          <View key={device.deviceId} style={[styles.securityDevice, device.current && styles.computerCardActive]}>
            <View style={styles.securityDeviceInfo}>
              <Text style={styles.micro}>{device.current ? "THIS PHONE" : "PAIRED DEVICE"}</Text>
              <Text style={styles.computerName}>{device.name}</Text>
              <Text style={styles.computerAddress}>ID {device.deviceId.slice(-8).toUpperCase()}  /  PAIRED {formatSecurityDate(device.createdAt)}</Text>
            </View>
            <Pressable disabled={securityBusy} onPress={() => confirmRevoke(device)} style={styles.securityRevoke}>
              <Text style={styles.miniActionDanger}>REVOKE</Text>
            </Pressable>
          </View>
        )) : <Text style={styles.emptyState}>NO PAIRED DEVICES REPORTED</Text>}
      </Panel>

      <Panel number="08" title="SECURITY AUDIT">
        {events.length ? events.slice(0, 30).map((event) => (
          <View key={event.id} style={styles.auditEvent}>
            <Text style={styles.auditType}>{formatAuditType(event.type)}</Text>
            <Text style={styles.auditTime}>{formatSecurityDate(event.timestamp)}</Text>
            <Text style={styles.computerAddress}>ACTOR {event.actorDeviceId.slice(-8).toUpperCase()}  /  TARGET {(event.targetDeviceId ?? event.actorDeviceId).slice(-8).toUpperCase()}</Text>
          </View>
        )) : <Text style={styles.emptyState}>NO SECURITY EVENTS RECORDED</Text>}
        <Pressable disabled={loadingSecurity || securityBusy} onPress={() => void refreshSecurity()} style={styles.textAction}>
          <Text style={styles.textActionLabel}>REFRESH SECURITY DATA</Text>
        </Pressable>
      </Panel>
    </View>
  );
}

function formatSecurityDate(value?: string): string {
  if (!value) return "LEGACY PAIRING";
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? t("unknown") : formatDateTime(date).toUpperCase();
}

function formatAuditType(value: SecurityAuditEvent["type"]): string {
  return value.replace(/-/g, " ").toUpperCase();
}

type ActivitySection = "status" | "commands" | "transfer";

function ActivityPanel({
  activity,
  busy,
  computer,
  onClearHistory,
  onClearStatusEvents,
  onCreateRoutine,
  onDeleteRoutine,
  onNotificationPreferenceChange,
  onRepeat,
  onRunRoutine,
  onToggleFavourite,
  liveStatus,
  notificationPreferences,
  online,
}: {
  activity: ActivityData;
  busy: boolean;
  computer: PairedComputer | null;
  onClearHistory: () => void;
  onClearStatusEvents: () => void;
  onCreateRoutine: (name: string, commands: string) => Promise<void>;
  onDeleteRoutine: (routine: CommandRoutine) => void;
  onNotificationPreferenceChange: (key: keyof NotificationPreferences) => Promise<void>;
  onRepeat: (transcript: string, source?: CommandSource) => Promise<void>;
  onRunRoutine: (routine: CommandRoutine) => Promise<void>;
  onToggleFavourite: (transcript: string) => Promise<void>;
  liveStatus: LiveStatusState;
  notificationPreferences: NotificationPreferences;
  online: boolean;
}) {
  const [creating, setCreating] = useState(false);
  const [routineName, setRoutineName] = useState("");
  const [routineCommands, setRoutineCommands] = useState("");
  const [section, setSection] = useState<ActivitySection>("status");
  const [transferBusy, setTransferBusy] = useState(false);
  const [outboxFiles, setOutboxFiles] = useState<TransferFile[]>([]);
  const [transferLimit, setTransferLimit] = useState(25 * 1024 * 1024);
  const [transferError, setTransferError] = useState<string | null>(null);

  const saveRoutine = async () => {
    try {
      await onCreateRoutine(routineName, routineCommands);
      setRoutineName("");
      setRoutineCommands("");
      setCreating(false);
    } catch (error) {
      Alert.alert("Could not save routine", error instanceof Error ? error.message : String(error));
    }
  };

  const refreshOutbox = async (showErrors = true) => {
    if (!computer || !online) return;
    setTransferBusy(true);
    try {
      const result = await listPcOutbox(computer);
      setOutboxFiles(result.files);
      setTransferLimit(result.maximumFileBytes);
      setTransferError(null);
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      setTransferError(message);
      if (showErrors) Alert.alert("Could not load PC outbox", message);
    } finally {
      setTransferBusy(false);
    }
  };

  useEffect(() => {
    if (section === "transfer" && online) void refreshOutbox(false);
  }, [section, online, computer?.baseUrl]);

  const copyPhoneClipboardToPc = async () => {
    if (!computer) return;
    setTransferBusy(true);
    try {
      const text = await Clipboard.getStringAsync();
      if (!text) throw new Error("The phone clipboard does not contain text.");
      await writePcClipboard(computer, text);
      Alert.alert("Clipboard sent", `Copied ${text.length} characters to the Windows clipboard.`);
    } catch (error) {
      Alert.alert("Clipboard transfer failed", error instanceof Error ? error.message : String(error));
    } finally {
      setTransferBusy(false);
    }
  };

  const copyPcClipboardToPhone = async () => {
    if (!computer) return;
    setTransferBusy(true);
    try {
      const text = await readPcClipboard(computer);
      await Clipboard.setStringAsync(text);
      Alert.alert("Clipboard received", `Copied ${text.length} characters to the phone clipboard.`);
    } catch (error) {
      Alert.alert("Clipboard transfer failed", error instanceof Error ? error.message : String(error));
    } finally {
      setTransferBusy(false);
    }
  };

  const uploadAsset = async (uri: string, name: string, mimeType?: string | null) => {
    if (!computer) return;
    setTransferBusy(true);
    try {
      const result = await uploadToPc(computer, uri, name, mimeType ?? undefined);
      Alert.alert("Transfer complete", `${result.name} was saved to the protected PC inbox.`);
    } catch (error) {
      Alert.alert("File transfer failed", error instanceof Error ? error.message : String(error));
    } finally {
      setTransferBusy(false);
    }
  };

  const pickFileForPc = async () => {
    const result = await DocumentPicker.getDocumentAsync({ copyToCacheDirectory: true, multiple: false });
    if (!result.canceled) {
      const asset = result.assets[0];
      await uploadAsset(asset.uri, asset.name, asset.mimeType);
    }
  };

  const pickPhotoForPc = async () => {
    const permission = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!permission.granted) {
      Alert.alert("Photo permission required", "Allow photo access to select an image for transfer.");
      return;
    }
    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ["images"],
      allowsMultipleSelection: false,
      quality: 1,
    });
    if (!result.canceled) {
      const asset = result.assets[0];
      await uploadAsset(asset.uri, asset.fileName ?? `photo-${Date.now()}.jpg`, asset.mimeType);
    }
  };

  const receivePcFile = async (item: TransferFile) => {
    if (!computer) return;
    setTransferBusy(true);
    try {
      await downloadAndShareFromPc(computer, item);
    } catch (error) {
      Alert.alert("Download failed", error instanceof Error ? error.message : String(error));
    } finally {
      setTransferBusy(false);
    }
  };

  return (
    <View style={styles.activityStack}>
      <ActivitySectionNavigation active={section} onChange={setSection} />
      {section === "status" && <>
      <Panel number="03" title="LIVE PC / GELA STATUS">
        <View style={styles.diagnostics}>
          <DiagnosticLine label="PC LINK" value={liveStatus.reachable === null ? "CHECKING" : liveStatus.reachable ? "ONLINE" : "OFFLINE"} />
          <DiagnosticLine label="GELA WORKER" value={(liveStatus.status?.gela?.status ?? "UNKNOWN").replaceAll("_", " ").toUpperCase()} />
          <DiagnosticLine label="MICROPHONE" value={(liveStatus.status?.gela?.microphone_state ?? liveStatus.status?.gela?.microphone ?? "UNKNOWN").toUpperCase()} />
          <DiagnosticLine label="MODELS" value={(liveStatus.status?.gela?.models ?? "UNKNOWN").toUpperCase()} />
          <DiagnosticLine label="CATALOGUE" value={(liveStatus.status?.gela?.catalog ?? "UNKNOWN").toUpperCase()} />
          <DiagnosticLine label="LAST CHECK" value={liveStatus.lastCheckedAt ? formatDateTime(liveStatus.lastCheckedAt) : "WAITING"} />
          <DiagnosticLine label="PC STATUS UPDATED" value={liveStatus.status?.gela?.updated_at ? formatDateTime(liveStatus.status.gela.updated_at) : "UNKNOWN"} />
          {liveStatus.error && <Text style={styles.diagnosticError}>HEALTH CHECK  /  {liveStatus.error}</Text>}
        </View>
        <Readout title="LAST PC EXECUTION" warm>{liveStatus.status?.gela?.last_execution ?? "No execution reported yet."}</Readout>
      </Panel>

      <Panel number="04" title="SELECTED STATUS ALERTS">
        <Text style={styles.sectionCopy}>Alerts are off by default. Enable only the categories you want. Monitoring runs while Gela Mobile is open and pauses in the background.</Text>
        <PreferenceToggle
          enabled={notificationPreferences.connection}
          label="CONNECTION CHANGES"
          onPress={() => void onNotificationPreferenceChange("connection")}
        />
        <PreferenceToggle
          enabled={notificationPreferences.attention}
          label="GELA NEEDS ATTENTION"
          onPress={() => void onNotificationPreferenceChange("attention")}
        />
        <PreferenceToggle
          enabled={notificationPreferences.execution}
          label="PC ACTION COMPLETED"
          onPress={() => void onNotificationPreferenceChange("execution")}
        />
        <View style={styles.statusEventList}>
          <Text style={styles.readoutTitle}>RECENT STATUS EVENTS</Text>
          {activity.statusEvents.length ? activity.statusEvents.slice(0, 12).map((event) => (
            <View key={event.id} style={styles.statusEvent}>
              <View style={styles.historyHeader}>
                <Text style={styles.historyMeta}>{formatDateTime(event.createdAt)}</Text>
                <Text style={styles.statusEventKind}>{event.kind.toUpperCase()}</Text>
              </View>
              <Text style={styles.statusEventTitle}>{event.title}</Text>
              <Text style={styles.historyMessage}>{event.message}</Text>
            </View>
          )) : <Text style={styles.emptyState}>NO STATUS CHANGES THIS SESSION</Text>}
        </View>
        {!!activity.statusEvents.length && (
          <Pressable disabled={busy} onPress={onClearStatusEvents} style={styles.textAction}>
            <Text style={styles.textActionDanger}>CLEAR STATUS EVENTS</Text>
          </Pressable>
        )}
      </Panel>
      </>}

      {section === "commands" && <>
      <Panel number="05" title="FAVOURITE COMMANDS">
        {activity.favourites.length ? activity.favourites.map((item) => (
          <View key={item.id} style={styles.activityCard}>
            <Text style={styles.activityCommand}>{item.transcript}</Text>
            <View style={styles.inlineActions}>
              <Pressable disabled={busy || !online} onPress={() => void onRepeat(item.transcript, "favourite")} style={styles.inlineAction}>
                <Text style={[styles.miniActionText, (busy || !online) && styles.mutedAction]}>RUN</Text>
              </Pressable>
              <Pressable disabled={busy} onPress={() => void onToggleFavourite(item.transcript)} style={styles.inlineAction}>
                <Text style={styles.miniActionDanger}>REMOVE</Text>
              </Pressable>
            </View>
          </View>
        )) : <Text style={styles.emptyState}>NO FAVOURITES YET</Text>}
      </Panel>

      <Panel number="06" title="BOUNDED ROUTINES">
        {activity.routines.map((routine) => (
          <View key={routine.id} style={styles.activityCard}>
            <Text style={styles.routineName}>{routine.name}</Text>
            <Text style={styles.routineSummary}>{routine.commands.length} COMMANDS  /  {routine.commands.join("  →  ")}</Text>
            <View style={styles.inlineActions}>
              <Pressable disabled={busy || !online} onPress={() => void onRunRoutine(routine)} style={styles.inlineAction}>
                <Text style={[styles.miniActionText, (busy || !online) && styles.mutedAction]}>RUN ROUTINE</Text>
              </Pressable>
              <Pressable disabled={busy} onPress={() => onDeleteRoutine(routine)} style={styles.inlineAction}>
                <Text style={styles.miniActionDanger}>DELETE</Text>
              </Pressable>
            </View>
          </View>
        ))}
        {!activity.routines.length && !creating && <Text style={styles.emptyState}>NO ROUTINES SAVED</Text>}
        {creating && (
          <View style={styles.routineEditor}>
            <FieldLabel>ROUTINE NAME</FieldLabel>
            <TextInput
              editable={!busy}
              maxLength={60}
              onChangeText={setRoutineName}
              placeholder="Morning workspace"
              placeholderTextColor={c.textGhost}
              style={styles.input}
              value={routineName}
            />
            <FieldLabel>COMMANDS — ONE PER LINE</FieldLabel>
            <TextInput
              editable={!busy}
              multiline
              onChangeText={setRoutineCommands}
              placeholder={"გახსენი ბრაუზერი\nგახსენი სთიმი"}
              placeholderTextColor={c.textGhost}
              style={[styles.input, styles.routineInput]}
              textAlignVertical="top"
              value={routineCommands}
            />
            <Text style={styles.hint}>2–6 COMMANDS  /  POWER AND WAKE ACTIONS ARE BLOCKED</Text>
            <PrimaryButton busy={busy} disabled={!routineName.trim() || !routineCommands.trim()} label="SAVE ROUTINE" onPress={() => void saveRoutine()} />
          </View>
        )}
        <Pressable disabled={busy} onPress={() => setCreating((value) => !value)} style={styles.textAction}>
          <Text style={styles.textActionLabel}>{creating ? "CANCEL ROUTINE EDITOR" : "＋ CREATE ROUTINE"}</Text>
        </Pressable>
      </Panel>

      <Panel number="07" title="LOCAL COMMAND HISTORY">
        {activity.history.length ? activity.history.slice(0, 40).map((item) => (
          <View key={item.id} style={styles.historyCard}>
            <View style={styles.historyHeader}>
              <Text style={styles.historyMeta}>{formatDateTime(item.createdAt)}  /  {item.computerName}</Text>
              <Text style={[styles.historyStatus, item.status === "executed" && styles.historySuccess]}>{item.status.toUpperCase()}</Text>
            </View>
            <Text style={styles.activityCommand}>{item.transcript}</Text>
            <Text numberOfLines={2} style={styles.historyMessage}>{item.message}</Text>
            <View style={styles.inlineActions}>
              <Pressable disabled={busy || !online} onPress={() => void onRepeat(item.transcript)} style={styles.inlineAction}>
                <Text style={[styles.miniActionText, (busy || !online) && styles.mutedAction]}>REPEAT</Text>
              </Pressable>
              <Pressable disabled={busy} onPress={() => void onToggleFavourite(item.transcript)} style={styles.inlineAction}>
                <Text style={styles.miniActionText}>{isFavourite(activity, item.transcript) ? "★ SAVED" : "☆ FAVOURITE"}</Text>
              </Pressable>
            </View>
          </View>
        )) : <Text style={styles.emptyState}>NO COMMAND ACTIVITY</Text>}
        {!!activity.history.length && (
          <Pressable disabled={busy} onPress={onClearHistory} style={styles.textAction}>
            <Text style={styles.textActionDanger}>CLEAR HISTORY</Text>
          </Pressable>
        )}
      </Panel>
      </>}

      {section === "transfer" && (
        <>
          <Panel number="08" title="EXPLICIT CLIPBOARD EXCHANGE">
            <Text style={styles.sectionCopy}>Clipboard text moves only when you tap a direction. Gela never monitors either clipboard continuously.</Text>
            <View style={styles.transferButtonRow}>
              <Pressable disabled={transferBusy || !online} onPress={() => void copyPhoneClipboardToPc()} style={styles.transferButton}>
                <Text style={[styles.transferButtonText, (transferBusy || !online) && styles.mutedAction]}>PHONE → PC</Text>
              </Pressable>
              <Pressable disabled={transferBusy || !online} onPress={() => void copyPcClipboardToPhone()} style={styles.transferButton}>
                <Text style={[styles.transferButtonText, (transferBusy || !online) && styles.mutedAction]}>PC → PHONE</Text>
              </Pressable>
            </View>
          </Panel>

          <Panel number="09" title="PHONE TO PC / PROTECTED INBOX">
            <Text style={styles.sectionCopy}>Select one file or photo. It is saved without opening to Gela’s dedicated PC inbox. Maximum {formatBytes(transferLimit)}.</Text>
            <View style={styles.transferButtonRow}>
              <Pressable disabled={transferBusy || !online} onPress={() => void pickFileForPc()} style={styles.transferButton}>
                <Text style={[styles.transferButtonText, (transferBusy || !online) && styles.mutedAction]}>SELECT FILE</Text>
              </Pressable>
              <Pressable disabled={transferBusy || !online} onPress={() => void pickPhotoForPc()} style={styles.transferButton}>
                <Text style={[styles.transferButtonText, (transferBusy || !online) && styles.mutedAction]}>SELECT PHOTO</Text>
              </Pressable>
            </View>
          </Panel>

          <Panel number="10" title="PC OUTBOX / SAVE TO PHONE">
            <Text style={styles.sectionCopy}>Only files deliberately placed in the PC’s Gela outbox are visible here. Android’s save/open sheet chooses the final destination.</Text>
            <Pressable disabled={transferBusy || !online} onPress={() => void refreshOutbox()} style={styles.textAction}>
              <Text style={styles.textActionLabel}>{transferBusy ? "REFRESHING…" : "REFRESH PC OUTBOX"}</Text>
            </Pressable>
            {transferError && <Text style={styles.diagnosticError}>TRANSFER  /  {transferError}</Text>}
            {outboxFiles.length ? outboxFiles.map((item) => (
              <View key={item.id} style={styles.transferFileCard}>
                <View style={styles.transferFileInfo}>
                  <Text numberOfLines={1} style={styles.transferFileName}>{item.name}</Text>
                  <Text style={styles.historyMeta}>{formatBytes(item.size)}  /  {formatDateTime(item.modifiedAt)}</Text>
                </View>
                <Pressable disabled={transferBusy || !online} onPress={() => void receivePcFile(item)} style={styles.transferSaveAction}>
                  <Text style={[styles.miniActionText, (transferBusy || !online) && styles.mutedAction]}>SAVE / OPEN</Text>
                </Pressable>
              </View>
            )) : <Text style={styles.emptyState}>PC OUTBOX IS EMPTY</Text>}
          </Panel>
        </>
      )}
    </View>
  );
}

function ActivitySectionNavigation({ active, onChange }: { active: ActivitySection; onChange: (section: ActivitySection) => void }) {
  return (
    <View style={styles.activitySectionNavigation}>
      {(["status", "commands", "transfer"] as ActivitySection[]).map((item) => (
        <Pressable key={item} onPress={() => onChange(item)} style={[styles.activitySectionItem, active === item && styles.activitySectionItemActive]}>
          <Text style={[styles.navText, active === item && styles.navTextActive]}>{item.toUpperCase()}</Text>
        </Pressable>
      ))}
    </View>
  );
}

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${formatDecimal(bytes / 1024)} KB`;
  return `${formatDecimal(bytes / (1024 * 1024))} MB`;
}

function PreferenceToggle({ enabled, label, onPress }: { enabled: boolean; label: string; onPress: () => void }) {
  return (
    <Pressable accessibilityRole="switch" accessibilityState={{ checked: enabled }} onPress={onPress} style={styles.preferenceRow}>
      <Text style={styles.preferenceLabel}>{label}</Text>
      <View style={[styles.toggleTrack, enabled && styles.toggleTrackOn]}>
        <View style={[styles.toggleKnob, enabled && styles.toggleKnobOn]} />
      </View>
    </Pressable>
  );
}

function BottomNavigation({ active, onChange }: { active: AppView; onChange: (view: AppView) => void }) {
  return (
    <View style={styles.bottomNavigation}>
      {(["command", "activity", "computers", "security"] as AppView[]).map((item) => (
        <Pressable key={item} onPress={() => onChange(item)} style={[styles.navItem, active === item && styles.navItemActive]}>
          <Text style={[styles.navText, active === item && styles.navTextActive]}>{item.toUpperCase()}</Text>
        </Pressable>
      ))}
    </View>
  );
}

type VoiceState = ReturnType<typeof usePushToTalk>;

function CommandPanel({
  busy,
  command,
  computer,
  onCommandChange,
  onForget,
  onReconnect,
  onWake,
  onRecognitionModeChange,
  onSend,
  online,
  recognitionMode,
  result,
  voice,
}: {
  busy: boolean; command: string; computer: PairedComputer; onCommandChange: (value: string) => void;
  onForget: () => void; onReconnect: () => void; onWake: () => void; onRecognitionModeChange: () => void;
  onSend: () => void; online: boolean; recognitionMode: RecognitionMode;
  result: CommandResponse | null; voice: VoiceState;
}) {
  const listening = voice.listening;
  return (
    <Panel number="01" title="VOICE COMMAND DECK">
      <View style={styles.nodeRow}>
        <View style={styles.flex}>
          <Text style={styles.micro}>CONNECTED NODE</Text>
          <Text style={styles.nodeName} numberOfLines={1}>{computer.computerName}</Text>
        </View>
        <View style={styles.signal} accessibilityLabel={translateText("Wi-Fi link active")}>
          {[7, 12, 17, 22].map((height) => <View key={height} style={[styles.signalBar, { height }]} />)}
        </View>
      </View>

      {!online && <PrimaryButton busy={busy} disabled={false} label="RECONNECT TO SAVED PC" onPress={onReconnect} />}
      {!online && <PrimaryButton busy={busy} disabled={false} label="WAKE SAVED PC" onPress={onWake} />}

      <Pressable
        accessibilityLabel={translateText("Change voice recognition engine")}
        accessibilityRole="button"
        disabled={busy || listening}
        onPress={onRecognitionModeChange}
        style={({ pressed }) => [styles.engineRow, pressed && styles.pressed]}
      >
        <Text style={styles.engineLabel}>VOICE ENGINE</Text>
        <Text style={styles.engineValue}>
          {recognitionMode === "pc"
            ? online ? "PC ACCURATE  ›" : "ANDROID FALLBACK  ›"
            : "ANDROID FAST  ›"}
        </Text>
      </Pressable>

      <Pressable
        accessibilityLabel={translateText(listening ? "Stop listening and send command" : "Start voice command")}
        accessibilityRole="button"
        disabled={busy}
        onPress={listening ? voice.stop : voice.start}
        style={({ pressed }) => [styles.voiceDeck, listening && styles.voiceDeckLive, pressed && styles.pressed, busy && styles.disabled]}
      >
        <View style={[styles.orbHalo, listening && styles.orbHaloLive]}>
          <View style={[styles.orbOuter, listening && styles.orbOuterLive]}>
            <View style={styles.orbMiddle}>
              <View style={[styles.orbCore, listening && styles.orbCoreLive]}>
                <Text style={styles.micGlyph}>{listening ? "■" : "●"}</Text>
              </View>
            </View>
          </View>
        </View>
        <Text style={[styles.voiceLabel, listening && styles.voiceLabelLive]}>{listening ? "TAP TO TRANSMIT" : "TAP TO SPEAK"}</Text>
        <Text style={styles.voiceState}>{listening ? "LISTENING  /  VOICE CAPTURE ACTIVE" : busy ? "PROCESSING  /  AWAITING PC" : "READY  /  MICROPHONE STANDBY"}</Text>
        <View style={styles.waveform}>
          {[8, 14, 23, 11, 28, 17, 9, 21, 13, 7].map((height, index) => (
            <View key={`${height}-${index}`} style={[styles.waveBar, { height }, listening && styles.waveLive]} />
          ))}
        </View>
      </Pressable>

      {!!voice.transcript && <Readout title="CAPTURED COMMAND" warm>“{voice.transcript}”</Readout>}
      {!!voice.error && <Text style={styles.error}>⚠ {voice.error}</Text>}
      {result && <Readout title="GELA RESPONSE">{result.message}</Readout>}

      <FieldLabel>MANUAL COMMAND</FieldLabel>
      <View style={styles.commandRow}>
        <TextInput
          accessibilityLabel="Manual command"
          editable={!busy}
          onChangeText={onCommandChange}
          onSubmitEditing={onSend}
          placeholder="Type a command…"
          placeholderTextColor={c.textGhost}
          returnKeyType="send"
          style={styles.commandInput}
          value={command}
        />
        <PrimaryButton busy={busy} compact disabled={!command.trim()} label="SEND" onPress={onSend} />
      </View>
      <Pressable accessibilityRole="button" hitSlop={12} onPress={onForget} style={styles.forget}>
        <Text style={styles.forgetText}>DISCONNECT  /  FORGET THIS PC</Text>
      </Pressable>
    </Panel>
  );
}

function Panel({ children, number, title }: { children: React.ReactNode; number: string; title: string }) {
  return (
    <View style={styles.panel}>
      <View style={styles.cornerTop} /><View style={styles.cornerBottom} />
      <View style={styles.panelHeader}>
        <Text style={styles.panelNumber}>{number}</Text><Text style={styles.panelTitle}>{title}</Text><View style={styles.panelRule} />
      </View>
      <View style={styles.panelBody}>{children}</View>
    </View>
  );
}

function Step({ number, text }: { number: string; text: string }) {
  return <View style={styles.step}><Text style={styles.stepNumber}>{number}</Text><Text style={styles.stepText}>{text}</Text></View>;
}

function FieldLabel({ children }: { children: React.ReactNode }) {
  return <Text style={styles.fieldLabel}>{children}</Text>;
}

function Readout({ children, title, warm = false }: { children: React.ReactNode; title: string; warm?: boolean }) {
  return (
    <View style={[styles.readout, warm && styles.readoutWarm]}>
      <Text style={[styles.readoutTitle, warm && styles.readoutTitleWarm]}>{title}</Text>
      <Text style={styles.readoutText}>{children}</Text>
    </View>
  );
}

function PrimaryButton({ busy, compact = false, disabled, label, onPress }: {
  busy: boolean; compact?: boolean; disabled: boolean; label: string; onPress: () => void;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      disabled={busy || disabled}
      onPress={onPress}
      style={({ pressed }) => [styles.button, compact && styles.buttonCompact, pressed && styles.buttonPressed, (busy || disabled) && styles.disabled]}
    >
      {busy ? <ActivityIndicator color={c.text} /> : <Text style={styles.buttonText}>{label}  ›</Text>}
    </Pressable>
  );
}

function GridBackground() {
  return (
    <View pointerEvents="none" style={StyleSheet.absoluteFill}>
      {GRID.map((line) => <View key={`h${line}`} style={[styles.gridH, { top: line * 40 }]} />)}
      {GRID.map((line) => <View key={`v${line}`} style={[styles.gridV, { left: line * 40 }]} />)}
      <View style={styles.glowTop} /><View style={styles.glowBottom} />
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 }, safe: { flex: 1, backgroundColor: c.bg },
  loading: { flex: 1, alignItems: "center", justifyContent: "center", gap: 15, backgroundColor: c.bg },
  boot: { color: c.crimsonDim, fontFamily: c.mono, fontSize: 10, letterSpacing: 2 },
  page: { flexGrow: 1, width: "100%", maxWidth: 620, alignSelf: "center", paddingHorizontal: 20, paddingTop: 26, paddingBottom: 24 },
  gridH: { position: "absolute", left: 0, right: 0, height: 1, backgroundColor: c.crimsonGrid },
  gridV: { position: "absolute", top: 0, bottom: 0, width: 1, backgroundColor: c.crimsonGrid },
  glowTop: { position: "absolute", width: 280, height: 280, borderRadius: 140, top: -180, right: -110, backgroundColor: "rgba(200,57,43,0.07)" },
  glowBottom: { position: "absolute", width: 240, height: 240, borderRadius: 120, bottom: -170, left: -120, backgroundColor: "rgba(138,32,32,0.06)" },
  header: { marginBottom: 24 }, brandRow: { minHeight: 46, flexDirection: "row", alignItems: "center" },
  logoFrame: { width: 42, height: 42, borderRadius: 4, overflow: "hidden", borderWidth: 1, borderColor: c.crimsonDim, backgroundColor: c.crimsonWash },
  logo: { width: "100%", height: "100%" }, brandCopy: { flex: 1, marginLeft: 11 },
  brand: { color: c.crimsonSoft, fontFamily: c.display, fontSize: 20, fontWeight: "900", letterSpacing: 5 },
  brandSub: { color: c.textMuted, fontFamily: c.mono, fontSize: 8, letterSpacing: 1.25 },
  languageRow: { marginTop: 10, flexDirection: "row", alignItems: "center", justifyContent: "flex-end", gap: 6 },
  languageLabel: { marginRight: 3, color: c.textGhost, fontFamily: c.mono, fontSize: 7, letterSpacing: 1.1 },
  languageButton: { minWidth: 34, paddingHorizontal: 8, paddingVertical: 5, alignItems: "center", borderWidth: 1, borderColor: c.crimsonBorder, backgroundColor: c.surfaceDeep },
  languageButtonActive: { borderColor: c.crimsonDim, backgroundColor: c.crimsonWash },
  languageButtonText: { color: c.textGhost, fontFamily: c.mono, fontSize: 8, letterSpacing: 1 },
  languageButtonTextActive: { color: c.crimsonSoft },
  headerLine: { height: 1, marginTop: 14, backgroundColor: c.crimsonBorder }, headerLineHot: { width: "36%", height: 1, backgroundColor: c.crimson },
  eyebrow: { marginTop: 20, color: c.crimsonSoft, fontFamily: c.mono, fontSize: 9, letterSpacing: 1.5 },
  title: { marginTop: 9, color: c.text, fontFamily: c.display, fontSize: 34, lineHeight: 39, fontWeight: "800", letterSpacing: 0.3 },
  subtitle: { marginTop: 9, color: c.textSecondary, fontSize: 14, lineHeight: 21 },
  statusPill: { minWidth: 78, height: 28, paddingHorizontal: 9, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 6, borderRadius: 2, borderWidth: 1, borderColor: c.crimsonBorder, backgroundColor: c.surfaceDeep },
  statusLinked: { borderColor: "rgba(212,113,42,0.42)", backgroundColor: "rgba(212,113,42,0.08)" },
  statusActive: { borderColor: c.crimsonDim, backgroundColor: c.crimsonWash },
  statusDot: { width: 5, height: 5, borderRadius: 3, backgroundColor: c.textGhost }, dotLinked: { backgroundColor: c.amberSoft }, dotActive: { backgroundColor: c.crimsonSoft },
  statusText: { color: c.textMuted, fontFamily: c.mono, fontSize: 8, letterSpacing: 1 }, statusTextLinked: { color: c.amberSoft }, statusTextActive: { color: c.crimsonSoft },
  panel: { position: "relative", overflow: "hidden", borderWidth: 1, borderColor: c.crimsonBorder, borderRadius: 2, backgroundColor: c.surface },
  cornerTop: { position: "absolute", zIndex: 2, top: -1, left: -1, width: 22, height: 22, borderTopWidth: 2, borderLeftWidth: 2, borderColor: c.crimson },
  cornerBottom: { position: "absolute", zIndex: 2, right: -1, bottom: -1, width: 22, height: 22, borderRightWidth: 2, borderBottomWidth: 2, borderColor: c.crimsonDim },
  panelHeader: { minHeight: 40, paddingHorizontal: 14, flexDirection: "row", alignItems: "center", borderBottomWidth: 1, borderColor: c.crimsonBorder, backgroundColor: c.crimsonWash },
  panelNumber: { color: c.crimsonSoft, fontFamily: c.mono, fontSize: 9 }, panelTitle: { marginLeft: 10, color: c.textSecondary, fontFamily: c.mono, fontSize: 9, letterSpacing: 1.5 },
  panelRule: { flex: 1, height: 1, marginLeft: 12, backgroundColor: c.crimsonBorder }, panelBody: { padding: 16, gap: 12 },
  steps: { gap: 8, marginBottom: 3 }, step: { minHeight: 42, flexDirection: "row", alignItems: "center", borderLeftWidth: 2, borderLeftColor: c.crimsonDim, backgroundColor: c.surfaceWarm },
  stepNumber: { width: 44, textAlign: "center", color: c.crimsonSoft, fontFamily: c.mono, fontSize: 9 }, stepText: { flex: 1, paddingVertical: 9, paddingRight: 10, color: c.textSecondary, fontSize: 12, lineHeight: 17 },
  fieldLabel: { marginTop: 4, color: c.crimsonSoft, fontFamily: c.mono, fontSize: 9, letterSpacing: 1.4 },
  input: { minHeight: 52, paddingHorizontal: 14, borderWidth: 1, borderColor: c.crimsonBorder, borderRadius: 2, backgroundColor: "rgba(5,5,6,0.78)", color: c.text, fontFamily: c.mono, fontSize: 15 },
  codeInput: { textAlign: "center", color: c.crimsonSoft, fontSize: 18, letterSpacing: 8 }, hint: { marginTop: -7, color: c.textGhost, fontFamily: c.mono, fontSize: 8, letterSpacing: 0.7 },
  button: { minHeight: 52, marginTop: 4, alignItems: "center", justifyContent: "center", borderWidth: 1, borderColor: c.crimson, borderRadius: 2, backgroundColor: c.crimsonWash },
  buttonCompact: { minWidth: 82, minHeight: 50, marginTop: 0, paddingHorizontal: 12 }, buttonPressed: { backgroundColor: c.crimson, transform: [{ scale: 0.985 }] },
  buttonText: { color: c.crimsonSoft, fontFamily: c.tactical, fontSize: 12, fontWeight: "900", letterSpacing: 1.2 }, disabled: { opacity: 0.38 },
  securityNote: { marginTop: 2, padding: 11, flexDirection: "row", gap: 9, borderWidth: 1, borderColor: c.crimsonBorder, backgroundColor: c.surfaceWarm }, securityGlyph: { color: c.crimsonSoft, fontSize: 18 }, securityText: { flex: 1, color: c.textMuted, fontSize: 10, lineHeight: 15 },
  nodeRow: { flexDirection: "row", alignItems: "flex-end", paddingBottom: 11, borderBottomWidth: 1, borderColor: c.crimsonBorder }, micro: { color: c.textGhost, fontFamily: c.mono, fontSize: 8, letterSpacing: 1.2 }, nodeName: { marginTop: 4, color: c.amberSoft, fontFamily: c.mono, fontSize: 12 },
  signal: { height: 23, flexDirection: "row", alignItems: "flex-end", gap: 3 }, signalBar: { width: 3, backgroundColor: c.amberSoft },
  engineRow: { minHeight: 34, paddingHorizontal: 10, flexDirection: "row", alignItems: "center", justifyContent: "space-between", borderWidth: 1, borderColor: c.crimsonBorder, backgroundColor: c.surfaceWarm },
  engineLabel: { color: c.textGhost, fontFamily: c.mono, fontSize: 8, letterSpacing: 1.1 },
  engineValue: { color: c.amberSoft, fontFamily: c.mono, fontSize: 8, letterSpacing: 0.8 },
  voiceDeck: { minHeight: 254, paddingVertical: 18, alignItems: "center", justifyContent: "center", borderWidth: 1, borderColor: c.crimsonBorder, backgroundColor: "rgba(20,16,16,0.48)" },
  voiceDeckLive: { borderColor: c.crimsonDim, backgroundColor: c.crimsonWash }, pressed: { opacity: 0.82 },
  orbHalo: { width: 128, height: 128, borderRadius: 64, alignItems: "center", justifyContent: "center", borderWidth: 1, borderColor: c.crimsonBorder, backgroundColor: "rgba(200,57,43,0.025)" },
  orbHaloLive: { borderColor: "rgba(200,57,43,0.34)", backgroundColor: c.crimsonWash },
  orbOuter: { width: 100, height: 100, borderRadius: 50, alignItems: "center", justifyContent: "center", borderWidth: 1, borderColor: c.crimsonDim, backgroundColor: "#2a1515" },
  orbOuterLive: { borderColor: c.crimsonSoft, backgroundColor: "#3a2020" },
  orbMiddle: { width: 76, height: 76, borderRadius: 38, alignItems: "center", justifyContent: "center", borderWidth: 1, borderColor: c.crimsonBorder, backgroundColor: "#150505" },
  orbCore: { width: 48, height: 48, borderRadius: 24, alignItems: "center", justifyContent: "center", borderWidth: 1, borderColor: c.crimson, backgroundColor: "#060303" }, orbCoreLive: { backgroundColor: c.crimsonWash, borderColor: c.crimsonSoft },
  micGlyph: { color: c.crimsonSoft, fontSize: 19 }, voiceLabel: { marginTop: 14, color: c.crimsonSoft, fontFamily: c.tactical, fontSize: 13, fontWeight: "800", letterSpacing: 2 }, voiceLabelLive: { color: c.text },
  voiceState: { marginTop: 6, color: c.textGhost, fontFamily: c.mono, fontSize: 8, letterSpacing: 0.9 }, waveform: { height: 30, marginTop: 13, flexDirection: "row", alignItems: "center", gap: 4 }, waveBar: { width: 2, backgroundColor: c.crimsonDim }, waveLive: { backgroundColor: c.crimsonSoft },
  readout: { padding: 12, borderWidth: 1, borderColor: c.crimsonBorder, borderLeftWidth: 3, borderLeftColor: c.crimson, backgroundColor: c.crimsonWash }, readoutWarm: { borderColor: "rgba(212,113,42,0.22)", borderLeftColor: c.amber, backgroundColor: "rgba(212,113,42,0.05)" },
  readoutTitle: { color: c.crimsonSoft, fontFamily: c.mono, fontSize: 8, letterSpacing: 1.3 }, readoutTitleWarm: { color: c.amberSoft }, readoutText: { marginTop: 6, color: c.text, fontSize: 12, lineHeight: 18 }, error: { color: c.danger, fontFamily: c.mono, fontSize: 10, lineHeight: 16 },
  commandRow: { flexDirection: "row", gap: 8 }, commandInput: { flex: 1, minWidth: 0, minHeight: 50, paddingHorizontal: 12, borderWidth: 1, borderColor: c.crimsonBorder, borderRadius: 2, backgroundColor: "rgba(5,5,6,0.78)", color: c.text, fontSize: 13 },
  forget: { minHeight: 38, alignItems: "center", justifyContent: "center" }, forgetText: { color: c.textGhost, fontFamily: c.mono, fontSize: 8, letterSpacing: 1 },
  computerCard: { borderWidth: 1, borderColor: c.crimsonBorder, backgroundColor: c.surfaceWarm },
  computerCardActive: { borderColor: c.amber, backgroundColor: "rgba(212,113,42,0.05)" },
  computerMain: { minHeight: 68, padding: 12, flexDirection: "row", alignItems: "center" },
  computerName: { marginTop: 3, color: c.text, fontFamily: c.mono, fontSize: 12 },
  computerAddress: { marginTop: 4, color: c.textGhost, fontFamily: c.mono, fontSize: 8 },
  computerStatus: { color: c.textGhost, fontFamily: c.mono, fontSize: 8, letterSpacing: 1 },
  computerStatusOnline: { color: c.amberSoft },
  computerActions: { flexDirection: "row", borderTopWidth: 1, borderColor: c.crimsonBorder },
  miniAction: { flex: 1, minHeight: 34, alignItems: "center", justifyContent: "center", borderRightWidth: 1, borderColor: c.crimsonBorder },
  miniActionText: { color: c.amberSoft, fontFamily: c.mono, fontSize: 8, letterSpacing: 1 },
  miniActionDanger: { color: c.crimsonSoft, fontFamily: c.mono, fontSize: 8, letterSpacing: 1 },
  emptyState: { paddingVertical: 30, textAlign: "center", color: c.textGhost, fontFamily: c.mono, fontSize: 9, letterSpacing: 1.2 },
  diagnostics: { padding: 12, gap: 8, borderWidth: 1, borderColor: c.crimsonBorder, backgroundColor: "rgba(5,5,6,0.42)" },
  diagnosticLine: { flexDirection: "row", gap: 10, justifyContent: "space-between" },
  diagnosticLabel: { color: c.textGhost, fontFamily: c.mono, fontSize: 8, letterSpacing: 0.8 },
  diagnosticValue: { flex: 1, textAlign: "right", color: c.textSecondary, fontFamily: c.mono, fontSize: 8 },
  diagnosticError: { marginTop: 3, color: c.danger, fontFamily: c.mono, fontSize: 8, lineHeight: 13 },
  securityStatusRow: { minHeight: 60, padding: 12, flexDirection: "row", alignItems: "center", gap: 10, borderWidth: 1, borderColor: c.crimsonBorder, backgroundColor: c.surfaceWarm },
  securityDevice: { minHeight: 70, flexDirection: "row", borderWidth: 1, borderColor: c.crimsonBorder, backgroundColor: c.surfaceWarm },
  securityDeviceInfo: { flex: 1, minWidth: 0, padding: 11, justifyContent: "center" },
  securityRevoke: { width: 82, alignItems: "center", justifyContent: "center", borderLeftWidth: 1, borderColor: c.crimsonBorder },
  auditEvent: { padding: 11, gap: 4, borderLeftWidth: 2, borderLeftColor: c.crimsonDim, borderTopWidth: 1, borderRightWidth: 1, borderBottomWidth: 1, borderColor: c.crimsonBorder, backgroundColor: c.surfaceWarm },
  auditType: { color: c.crimsonSoft, fontFamily: c.mono, fontSize: 9, letterSpacing: 0.8 },
  auditTime: { color: c.textSecondary, fontFamily: c.mono, fontSize: 8 },
  activityStack: { gap: 14 },
  activitySectionNavigation: { minHeight: 42, flexDirection: "row", borderWidth: 1, borderColor: c.crimsonBorder, backgroundColor: c.surfaceDeep },
  activitySectionItem: { flex: 1, alignItems: "center", justifyContent: "center" },
  activitySectionItemActive: { backgroundColor: c.crimsonWash, borderBottomWidth: 2, borderColor: c.crimson },
  sectionCopy: { color: c.textMuted, fontSize: 10, lineHeight: 15 },
  preferenceRow: { minHeight: 44, paddingHorizontal: 11, flexDirection: "row", alignItems: "center", justifyContent: "space-between", borderWidth: 1, borderColor: c.crimsonBorder, backgroundColor: c.surfaceWarm },
  preferenceLabel: { flex: 1, color: c.textSecondary, fontFamily: c.mono, fontSize: 8, letterSpacing: 0.8 },
  toggleTrack: { width: 38, height: 20, padding: 2, justifyContent: "center", borderWidth: 1, borderColor: c.crimsonBorder, borderRadius: 10, backgroundColor: c.surfaceDeep },
  toggleTrackOn: { borderColor: c.crimson, backgroundColor: c.crimsonWash },
  toggleKnob: { width: 14, height: 14, borderRadius: 7, backgroundColor: c.textGhost },
  toggleKnobOn: { alignSelf: "flex-end", backgroundColor: c.crimsonSoft },
  statusEventList: { gap: 8, padding: 11, borderWidth: 1, borderColor: c.crimsonBorder, backgroundColor: "rgba(5,5,6,0.42)" },
  statusEvent: { borderWidth: 1, borderColor: c.crimsonBorder, borderLeftWidth: 2, borderLeftColor: c.amber, backgroundColor: c.surfaceWarm },
  statusEventKind: { color: c.amberSoft, fontFamily: c.mono, fontSize: 7, letterSpacing: 0.6 },
  statusEventTitle: { paddingHorizontal: 10, paddingTop: 8, color: c.text, fontSize: 11 },
  transferButtonRow: { flexDirection: "row", gap: 8 },
  transferButton: { flex: 1, minHeight: 48, alignItems: "center", justifyContent: "center", borderWidth: 1, borderColor: c.crimson, backgroundColor: c.crimsonWash },
  transferButtonText: { color: c.crimsonSoft, fontFamily: c.tactical, fontSize: 9, fontWeight: "800", letterSpacing: 0.8 },
  transferFileCard: { minHeight: 62, flexDirection: "row", alignItems: "stretch", borderWidth: 1, borderColor: c.crimsonBorder, backgroundColor: c.surfaceWarm },
  transferFileInfo: { flex: 1, minWidth: 0, padding: 11, justifyContent: "center", gap: 5 },
  transferFileName: { color: c.text, fontFamily: c.mono, fontSize: 10 },
  transferSaveAction: { width: 94, alignItems: "center", justifyContent: "center", borderLeftWidth: 1, borderColor: c.crimsonBorder },
  activityCard: { borderWidth: 1, borderColor: c.crimsonBorder, backgroundColor: c.surfaceWarm },
  activityCommand: { paddingHorizontal: 12, paddingTop: 11, paddingBottom: 9, color: c.text, fontSize: 12, lineHeight: 18 },
  inlineActions: { minHeight: 34, flexDirection: "row", borderTopWidth: 1, borderColor: c.crimsonBorder },
  inlineAction: { flex: 1, alignItems: "center", justifyContent: "center", borderRightWidth: 1, borderColor: c.crimsonBorder },
  mutedAction: { color: c.textGhost },
  routineName: { paddingHorizontal: 12, paddingTop: 11, color: c.amberSoft, fontFamily: c.mono, fontSize: 11, letterSpacing: 0.6 },
  routineSummary: { paddingHorizontal: 12, paddingTop: 6, paddingBottom: 11, color: c.textMuted, fontFamily: c.mono, fontSize: 8, lineHeight: 13 },
  routineEditor: { gap: 12, padding: 12, borderWidth: 1, borderColor: c.crimsonBorder, backgroundColor: "rgba(5,5,6,0.42)" },
  routineInput: { minHeight: 112, paddingTop: 13, paddingBottom: 13 },
  historyCard: { borderLeftWidth: 2, borderLeftColor: c.crimsonDim, borderTopWidth: 1, borderRightWidth: 1, borderBottomWidth: 1, borderColor: c.crimsonBorder, backgroundColor: c.surfaceWarm },
  historyHeader: { minHeight: 28, paddingHorizontal: 10, flexDirection: "row", alignItems: "center", justifyContent: "space-between", borderBottomWidth: 1, borderColor: c.crimsonBorder },
  historyMeta: { flex: 1, color: c.textGhost, fontFamily: c.mono, fontSize: 7 },
  historyStatus: { marginLeft: 8, color: c.danger, fontFamily: c.mono, fontSize: 7, letterSpacing: 0.6 },
  historySuccess: { color: c.amberSoft },
  historyMessage: { paddingHorizontal: 12, paddingBottom: 10, color: c.textMuted, fontSize: 10, lineHeight: 15 },
  textAction: { minHeight: 38, alignItems: "center", justifyContent: "center", borderWidth: 1, borderColor: c.crimsonBorder, backgroundColor: c.surfaceWarm },
  textActionLabel: { color: c.crimsonSoft, fontFamily: c.mono, fontSize: 8, letterSpacing: 1 },
  textActionDanger: { color: c.danger, fontFamily: c.mono, fontSize: 8, letterSpacing: 1 },
  bottomNavigation: { minHeight: 44, flexDirection: "row", borderWidth: 1, borderColor: c.crimsonBorder, backgroundColor: c.surfaceDeep },
  navItem: { flex: 1, alignItems: "center", justifyContent: "center" },
  navItemActive: { backgroundColor: c.crimsonWash, borderTopWidth: 2, borderColor: c.crimson },
  navText: { color: c.textGhost, fontFamily: c.mono, fontSize: 8, letterSpacing: 1.1 },
  navTextActive: { color: c.crimsonSoft },
  footer: { marginTop: 20, textAlign: "center", color: c.textGhost, fontFamily: c.mono, fontSize: 8, letterSpacing: 1.1 },
});
