"use client";

import { useCallback, useEffect, useRef, useState } from "react";

const MAX_RECORDING_SECONDS = 120;

function pickMimeType() {
  if (typeof MediaRecorder === "undefined") return "";
  for (const type of ["audio/webm;codecs=opus", "audio/webm", "audio/mp4", "audio/ogg;codecs=opus"]) {
    if (MediaRecorder.isTypeSupported(type)) return type;
  }
  return "";
}

// Records one spoken answer (audio only), sends it for transcription and returns the
// text so the candidate can review and edit it before sending. The audio is never kept.
export function useAnswerRecorder(sessionId: string, getStream: () => MediaStream | null) {
  const [recording, setRecording] = useState(false);
  const [transcribing, setTranscribing] = useState(false);
  const [seconds, setSeconds] = useState(0);
  const [error, setError] = useState("");
  const levelRef = useRef(0);

  const recorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const ownStreamRef = useRef<MediaStream | null>(null);
  const ctxRef = useRef<AudioContext | null>(null);
  const rafRef = useRef(0);
  const timerRef = useRef<number | undefined>(undefined);
  const resolveRef = useRef<((text: string | null) => void) | null>(null);

  const cleanup = useCallback(() => {
    cancelAnimationFrame(rafRef.current);
    window.clearInterval(timerRef.current);
    levelRef.current = 0;
    ownStreamRef.current?.getTracks().forEach(track => track.stop());
    ownStreamRef.current = null;
    void ctxRef.current?.close().catch(() => undefined);
    ctxRef.current = null;
  }, []);

  const upload = useCallback(async (blob: Blob): Promise<string | null> => {
    setTranscribing(true);
    try {
      const form = new FormData();
      form.append("audio", blob, "answer");
      const response = await fetch(`/api/sessions/${encodeURIComponent(sessionId)}/voice/transcribe`, { method: "POST", body: form, credentials: "same-origin" });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(data.error || "We could not transcribe that. You can type your answer instead.");
      if (!data.text) { setError("We did not hear anything. Check your microphone and try again, or type your answer."); return null; }
      return data.text as string;
    } catch (e) {
      setError(e instanceof Error ? e.message : "We could not transcribe that. You can type your answer instead.");
      return null;
    } finally {
      setTranscribing(false);
    }
  }, [sessionId]);

  const start = useCallback(async () => {
    if (recorderRef.current) return;
    setError("");
    try {
      const shared = getStream();
      const sharedAudio = shared?.getAudioTracks().filter(track => track.readyState === "live") ?? [];
      let stream: MediaStream;
      if (sharedAudio.length > 0) {
        stream = new MediaStream(sharedAudio.map(track => track.clone()));
      } else {
        stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true } });
      }
      ownStreamRef.current = stream;
      try {
        const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
        if (AudioCtx) {
          const ctx = new AudioCtx();
          const analyser = ctx.createAnalyser();
          analyser.fftSize = 512;
          ctx.createMediaStreamSource(stream).connect(analyser);
          ctxRef.current = ctx;
          const buffer = new Uint8Array(analyser.fftSize);
          const tick = () => {
            analyser.getByteTimeDomainData(buffer);
            let sum = 0;
            for (let i = 0; i < buffer.length; i += 1) { const v = (buffer[i] - 128) / 128; sum += v * v; }
            levelRef.current = levelRef.current * 0.6 + Math.min(1, Math.sqrt(sum / buffer.length) * 5) * 0.4;
            rafRef.current = requestAnimationFrame(tick);
          };
          rafRef.current = requestAnimationFrame(tick);
        }
      } catch {
        // The level meter is optional.
      }
      const mimeType = pickMimeType();
      const recorder = new MediaRecorder(stream, mimeType ? { mimeType } : undefined);
      chunksRef.current = [];
      recorder.ondataavailable = event => { if (event.data.size > 0) chunksRef.current.push(event.data); };
      recorder.onstop = async () => {
        const type = recorder.mimeType || mimeType || "audio/webm";
        const blob = new Blob(chunksRef.current, { type });
        recorderRef.current = null;
        setRecording(false);
        cleanup();
        const resolve = resolveRef.current;
        resolveRef.current = null;
        if (!resolve) return; // cancelled
        if (blob.size < 1500) { setError("That recording was too short. Hold on a little longer and try again."); resolve(null); return; }
        resolve(await upload(blob));
      };
      recorderRef.current = recorder;
      recorder.start();
      setRecording(true);
      setSeconds(0);
      timerRef.current = window.setInterval(() => {
        setSeconds(previous => {
          if (previous + 1 >= MAX_RECORDING_SECONDS) recorderRef.current?.state === "recording" && recorderRef.current.stop();
          return previous + 1;
        });
      }, 1000);
    } catch (e) {
      cleanup();
      recorderRef.current = null;
      setRecording(false);
      setError(e instanceof DOMException && e.name === "NotAllowedError"
        ? "Microphone permission was denied. Allow the microphone in your browser, or type your answer."
        : "We could not start the microphone. You can type your answer instead.");
    }
  }, [cleanup, getStream, upload]);

  /** Stops recording and resolves with the transcript (null on failure or when empty). */
  const stopAndTranscribe = useCallback(() => new Promise<string | null>(resolve => {
    const recorder = recorderRef.current;
    if (!recorder || recorder.state !== "recording") { resolve(null); return; }
    resolveRef.current = resolve;
    recorder.stop();
  }), []);

  const cancel = useCallback(() => {
    resolveRef.current = null;
    const recorder = recorderRef.current;
    if (recorder && recorder.state === "recording") recorder.stop();
    else cleanup();
    setRecording(false);
  }, [cleanup]);

  useEffect(() => () => {
    resolveRef.current = null;
    const recorder = recorderRef.current;
    if (recorder && recorder.state === "recording") recorder.stop();
    cleanup();
  }, [cleanup]);

  return { recording, transcribing, seconds, error, clearError: () => setError(""), levelRef, start, stopAndTranscribe, cancel };
}
