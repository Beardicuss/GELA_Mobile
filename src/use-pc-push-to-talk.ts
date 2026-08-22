import { requestRecordingPermissionsAsync, useAudioStream } from "expo-audio";
import { useCallback, useRef, useState } from "react";

type CapturedAudio = { data: ArrayBuffer; sampleRate: number; channels: number };

function joinBuffers(buffers: ArrayBuffer[]): ArrayBuffer {
  const size = buffers.reduce((total, buffer) => total + buffer.byteLength, 0);
  const joined = new Uint8Array(size);
  let offset = 0;
  for (const buffer of buffers) {
    joined.set(new Uint8Array(buffer), offset);
    offset += buffer.byteLength;
  }
  return joined.buffer;
}

export function usePcPushToTalk(
  onFinalAudio: (audio: CapturedAudio) => Promise<string | undefined>,
) {
  const [transcript, setTranscript] = useState("");
  const [error, setError] = useState<string | null>(null);
  const buffersRef = useRef<ArrayBuffer[]>([]);
  const formatRef = useRef({ sampleRate: 16_000, channels: 1 });
  const acceptingRef = useRef(false);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const callbackRef = useRef(onFinalAudio);
  callbackRef.current = onFinalAudio;

  const { stream, isStreaming } = useAudioStream({
    sampleRate: 16_000,
    channels: 1,
    encoding: "int16",
    onBuffer: (buffer) => {
      if (!acceptingRef.current) return;
      buffersRef.current.push(buffer.data.slice(0));
      formatRef.current = { sampleRate: buffer.sampleRate, channels: buffer.channels };
    },
  });

  const stop = useCallback(async () => {
    if (!acceptingRef.current) return;
    acceptingRef.current = false;
    if (timerRef.current) clearTimeout(timerRef.current);
    timerRef.current = null;
    stream.stop();
    const data = joinBuffers(buffersRef.current);
    if (data.byteLength < 1_600) {
      setError("The recording was too short. Tap, speak the command, then tap again.");
      return;
    }
    try {
      const value = await callbackRef.current({ data, ...formatRef.current });
      if (value) setTranscript(value);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : String(reason));
    }
  }, [stream]);

  const stopRef = useRef(stop);
  stopRef.current = stop;

  const start = useCallback(async () => {
    const permission = await requestRecordingPermissionsAsync();
    if (!permission.granted) {
      setError("Microphone permission is required.");
      return;
    }
    buffersRef.current = [];
    setTranscript("");
    setError(null);
    acceptingRef.current = true;
    await stream.start();
    timerRef.current = setTimeout(() => void stopRef.current(), 12_000);
  }, [stream]);

  return { listening: isStreaming, transcript, error, start, stop };
}
