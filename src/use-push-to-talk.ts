import {
  ExpoSpeechRecognitionModule,
  useSpeechRecognitionEvent,
} from "expo-speech-recognition";
import { useCallback, useRef, useState } from "react";

export function usePushToTalk(onFinalTranscript: (transcript: string) => void | Promise<void>) {
  const [listening, setListening] = useState(false);
  const [transcript, setTranscript] = useState("");
  const [error, setError] = useState<string | null>(null);
  const callbackRef = useRef(onFinalTranscript);
  callbackRef.current = onFinalTranscript;

  useSpeechRecognitionEvent("start", () => {
    setListening(true);
    setError(null);
  });
  useSpeechRecognitionEvent("end", () => setListening(false));
  useSpeechRecognitionEvent("result", (event) => {
    const value = event.results[0]?.transcript?.trim() ?? "";
    setTranscript(value);
    if (event.isFinal && value) void callbackRef.current(value);
  });
  useSpeechRecognitionEvent("error", (event) => {
    if (event.error !== "aborted") setError(event.message || event.error);
    setListening(false);
  });

  const start = useCallback(async () => {
    if (!ExpoSpeechRecognitionModule.isRecognitionAvailable()) {
      setError("Speech recognition is unavailable on this phone.");
      return;
    }
    const permission = await ExpoSpeechRecognitionModule.requestPermissionsAsync();
    if (!permission.granted) {
      setError("Microphone and speech-recognition permission are required.");
      return;
    }
    setTranscript("");
    setError(null);
    ExpoSpeechRecognitionModule.start({
      lang: "ka-GE",
      interimResults: true,
      continuous: false,
      maxAlternatives: 1,
      contextualStrings: ["გელა"],
    });
  }, []);

  const stop = useCallback(() => ExpoSpeechRecognitionModule.stop(), []);
  return { listening, transcript, error, start, stop };
}
