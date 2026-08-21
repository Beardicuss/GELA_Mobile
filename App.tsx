import { StatusBar } from "expo-status-bar";
import { useEffect, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  Image,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  SafeAreaView,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";

import { checkBridgeConnection, pairWithBridge, sendTextCommand } from "./src/bridge-client";
import { clearPairedComputer, loadPairedComputer, savePairedComputer } from "./src/connection-store";
import type { CommandResponse, PairedComputer } from "./src/protocol";
import { cardinal as c } from "./src/theme";
import { usePushToTalk } from "./src/use-push-to-talk";

const GRID = Array.from({ length: 14 }, (_, index) => index);
const POWER_COMMANDS: Record<string, string> = {
  "გამორთე კომპიუტერი": "Shut down the PC in five seconds?",
  "დაარესტარტე კომპიუტერი": "Restart the PC in five seconds?",
  "დააძინე კომპიუტერი": "Put the PC into standby now?",
};

export default function App() {
  const [computer, setComputer] = useState<PairedComputer | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [address, setAddress] = useState("");
  const [code, setCode] = useState("");
  const [command, setCommand] = useState("");
  const [result, setResult] = useState<CommandResponse | null>(null);
  const [online, setOnline] = useState(false);

  const transmitTranscript = async (transcript: string) => {
    if (!computer || !transcript.trim()) return;
    setBusy(true);
    setResult(null);
    try {
      setResult(await sendTextCommand(computer, transcript.trim()));
      setOnline(true);
    } catch (error) {
      setOnline(false);
      Alert.alert("Command failed", error instanceof Error ? error.message : String(error));
    } finally {
      setBusy(false);
    }
  };
  const submitTranscript = async (transcript: string) => {
    const normalized = transcript.trim().replace(/^გელა[\s,!.?]+/u, "").trim();
    const confirmation = POWER_COMMANDS[normalized];
    if (!confirmation) {
      await transmitTranscript(transcript);
      return;
    }
    Alert.alert("Confirm power command", confirmation, [
      { text: "Cancel", style: "cancel" },
      { text: "Confirm", style: "destructive", onPress: () => void transmitTranscript(transcript) },
    ]);
  };
  const voice = usePushToTalk(submitTranscript);

  useEffect(() => {
    void (async () => {
      const saved = await loadPairedComputer();
      setComputer(saved);
      if (saved) {
        try {
          await checkBridgeConnection(saved);
          setOnline(true);
        } catch {
          setOnline(false);
        }
      }
      setLoading(false);
    })();
  }, []);

  const reconnect = async () => {
    if (!computer) return;
    setBusy(true);
    try {
      await checkBridgeConnection(computer);
      setOnline(true);
    } catch (error) {
      setOnline(false);
      Alert.alert("PC is unavailable", error instanceof Error ? error.message : String(error));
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
      setOnline(true);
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
    await submitTranscript(nextCommand);
  };

  const forget = async () => {
    await clearPairedComputer();
    setComputer(null);
    setOnline(false);
    setResult(null);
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
          <Header computer={computer} active={busy || voice.listening} online={online} />
          {computer ? (
            <CommandPanel
              busy={busy}
              command={command}
              computer={computer}
              onCommandChange={setCommand}
              onForget={forget}
              onReconnect={reconnect}
              onSend={send}
              online={online}
              result={result}
              voice={voice}
            />
          ) : (
            <PairPanel address={address} busy={busy} code={code} onAddressChange={setAddress} onCodeChange={setCode} onPair={pair} />
          )}
          <Text style={styles.footer}>SOFTCURSE SYSTEMS  /  LOCAL COMMAND CHANNEL</Text>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

function Header({ computer, active, online }: { computer: PairedComputer | null; active: boolean; online: boolean }) {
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
      <View style={styles.headerLine}><View style={styles.headerLineHot} /></View>
      <Text style={styles.eyebrow}>{computer ? `◆ REMOTE CONTROL / ${online ? "ONLINE" : "SAVED PC OFFLINE"}` : "◆ SECURE PAIRING PROTOCOL"}</Text>
      <Text style={styles.title}>{computer ? "Command your PC" : "Connect to Gela"}</Text>
      <Text style={styles.subtitle}>
        {computer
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

type VoiceState = ReturnType<typeof usePushToTalk>;

function CommandPanel({ busy, command, computer, onCommandChange, onForget, onReconnect, onSend, online, result, voice }: {
  busy: boolean; command: string; computer: PairedComputer; onCommandChange: (value: string) => void;
  onForget: () => void; onReconnect: () => void; onSend: () => void; online: boolean; result: CommandResponse | null; voice: VoiceState;
}) {
  const listening = voice.listening;
  return (
    <Panel number="01" title="VOICE COMMAND DECK">
      <View style={styles.nodeRow}>
        <View style={styles.flex}>
          <Text style={styles.micro}>CONNECTED NODE</Text>
          <Text style={styles.nodeName} numberOfLines={1}>{computer.computerName}</Text>
        </View>
        <View style={styles.signal} accessibilityLabel="Wi-Fi link active">
          {[7, 12, 17, 22].map((height) => <View key={height} style={[styles.signalBar, { height }]} />)}
        </View>
      </View>

      {!online && <PrimaryButton busy={busy} disabled={false} label="RECONNECT TO SAVED PC" onPress={onReconnect} />}

      <Pressable
        accessibilityLabel={listening ? "Stop listening and send command" : "Start voice command"}
        accessibilityRole="button"
        disabled={busy || !online}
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
          editable={!busy && online}
          onChangeText={onCommandChange}
          onSubmitEditing={onSend}
          placeholder="Type a command…"
          placeholderTextColor={c.textGhost}
          returnKeyType="send"
          style={styles.commandInput}
          value={command}
        />
        <PrimaryButton busy={busy} compact disabled={!online || !command.trim()} label="SEND" onPress={onSend} />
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
  forget: { minHeight: 38, alignItems: "center", justifyContent: "center" }, forgetText: { color: c.textGhost, fontFamily: c.mono, fontSize: 8, letterSpacing: 1 }, footer: { marginTop: 20, textAlign: "center", color: c.textGhost, fontFamily: c.mono, fontSize: 8, letterSpacing: 1.1 },
});
