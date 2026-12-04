"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { pickBestBrowserVoice, splitIntoSpeechChunks } from "@/lib/voice-policy.mjs";

export type VoiceMode = "checking" | "natural" | "browser" | "none";

const TEST_PHRASE = "Hello, I'm Mzia, your AI interviewer. Can you hear me clearly?";

// Mzia's voice. Prefers the natural server voice (one chunk at a time, prefetching the
// next while the current plays), falls back to the best browser voice, and finally to
// silence plus subtitles. Never plays two utterances at once.
export function useMziaVoice(sessionId: string, enabled = true) {
  const [mode, setModeState] = useState<VoiceMode>("checking");
  const [stt, setStt] = useState(false);
  const [speaking, setSpeaking] = useState(false);
  const [loading, setLoading] = useState(false);
  const [muted, setMuted] = useState(false);
  const [volume, setVolume] = useState(1);
  const [chunks, setChunks] = useState<string[]>([]);
  const [activeChunk, setActiveChunk] = useState(-1);
  const [needsGesture, setNeedsGesture] = useState(false);
  const [level, setLevel] = useState(0);

  const modeRef = useRef<VoiceMode>("checking");
  const levelRef = useRef(0);
  const tokenRef = useRef(0);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const ctxRef = useRef<AudioContext | null>(null);
  const analyserRef = useRef<AnalyserNode | null>(null);
  const abortRef = useRef<AbortController | null>(null);
  const urlRef = useRef<string | null>(null);
  const cancelPlaybackRef = useRef<(() => void) | null>(null);
  const lastTextRef = useRef("");
  const failuresRef = useRef(0);
  const rafRef = useRef(0);
  const volumeRef = useRef(1);
  const mutedRef = useRef(false);
  const syntheticRef = useRef(false);

  const setMode = (next: VoiceMode) => { modeRef.current = next; setModeState(next); };

  useEffect(() => { volumeRef.current = volume; if (audioRef.current) audioRef.current.volume = volume; }, [volume]);
  useEffect(() => { mutedRef.current = muted; if (audioRef.current) audioRef.current.muted = muted; if (muted && typeof window !== "undefined") window.speechSynthesis?.cancel(); }, [muted]);

  const browserSupported = () => typeof window !== "undefined" && "speechSynthesis" in window;

  useEffect(() => {
    if (!enabled || !sessionId) return;
    let cancelled = false;
    fetch(`/api/sessions/${encodeURIComponent(sessionId)}/voice/capabilities`, { credentials: "same-origin", cache: "no-store" })
      .then(response => (response.ok ? response.json() : null))
      .catch(() => null)
      .then(data => {
        if (cancelled) return;
        setStt(Boolean(data?.stt));
        setMode(data?.tts ? "natural" : browserSupported() ? "browser" : "none");
      });
    return () => { cancelled = true; };
  }, [enabled, sessionId]);

  const startLevelLoop = () => {
    cancelAnimationFrame(rafRef.current);
    let frame = 0;
    const tick = () => {
      let target = 0;
      const analyser = analyserRef.current;
      if (syntheticRef.current) {
        // Browser voices expose no audio signal, so the mouth uses a gentle speech-like motion.
        target = 0.25 + 0.3 * Math.abs(Math.sin(performance.now() / 120));
      } else if (analyser) {
        const buffer = new Uint8Array(analyser.fftSize);
        analyser.getByteTimeDomainData(buffer);
        let sum = 0;
        for (let i = 0; i < buffer.length; i += 1) { const v = (buffer[i] - 128) / 128; sum += v * v; }
        target = Math.min(1, Math.sqrt(sum / buffer.length) * 4.5);
      }
      levelRef.current = levelRef.current * 0.6 + target * 0.4;
      frame += 1;
      if (frame % 3 === 0) setLevel(levelRef.current);
      rafRef.current = requestAnimationFrame(tick);
    };
    rafRef.current = requestAnimationFrame(tick);
  };
  const stopLevelLoop = () => {
    cancelAnimationFrame(rafRef.current);
    levelRef.current = 0;
    setLevel(0);
  };

  const ensureAudio = () => {
    if (!audioRef.current) {
      const audio = new Audio();
      audio.preload = "auto";
      audioRef.current = audio;
      try {
        const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
        if (AudioCtx) {
          const ctx = new AudioCtx();
          const source = ctx.createMediaElementSource(audio);
          const analyser = ctx.createAnalyser();
          analyser.fftSize = 512;
          source.connect(analyser);
          analyser.connect(ctx.destination);
          ctxRef.current = ctx;
          analyserRef.current = analyser;
        }
      } catch {
        analyserRef.current = null;
      }
    }
    audioRef.current.volume = volumeRef.current;
    audioRef.current.muted = mutedRef.current;
    void ctxRef.current?.resume().catch(() => undefined);
    return audioRef.current;
  };

  const stop = useCallback(() => {
    tokenRef.current += 1;
    abortRef.current?.abort();
    cancelPlaybackRef.current?.();
    cancelPlaybackRef.current = null;
    audioRef.current?.pause();
    if (typeof window !== "undefined") window.speechSynthesis?.cancel();
    syntheticRef.current = false;
    stopLevelLoop();
    setSpeaking(false);
    setLoading(false);
    setActiveChunk(-1);
  }, []);

  const fetchChunk = async (text: string, signal: AbortSignal) => {
    const response = await fetch(`/api/sessions/${encodeURIComponent(sessionId)}/voice/speak`, {
      method: "POST", credentials: "same-origin", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ text }), signal
    });
    if (!response.ok) throw new Error(`tts_${response.status}`);
    return response.blob();
  };

  const playBlob = (blob: Blob) => new Promise<void>((resolve, reject) => {
    const audio = ensureAudio();
    if (urlRef.current) URL.revokeObjectURL(urlRef.current);
    const url = URL.createObjectURL(blob);
    urlRef.current = url;
    const finish = () => { audio.onended = null; audio.onerror = null; cancelPlaybackRef.current = null; };
    audio.onended = () => { finish(); resolve(); };
    audio.onerror = () => { finish(); reject(new Error("audio_error")); };
    cancelPlaybackRef.current = () => { finish(); resolve(); };
    audio.src = url;
    audio.play().catch(error => { finish(); reject(error); });
  });

  const voicesReady = async () => {
    const synth = window.speechSynthesis;
    if (synth.getVoices().length > 0) return;
    await new Promise<void>(resolve => {
      const done = () => { synth.removeEventListener("voiceschanged", done); resolve(); };
      synth.addEventListener("voiceschanged", done);
      setTimeout(done, 700);
    });
  };

  const speakBrowser = async (parts: string[], from: number, token: number) => {
    if (!browserSupported()) return;
    await voicesReady();
    const voice = pickBestBrowserVoice(window.speechSynthesis.getVoices());
    syntheticRef.current = true;
    for (let i = from; i < parts.length; i += 1) {
      if (token !== tokenRef.current) return;
      setActiveChunk(i);
      await new Promise<void>(resolve => {
        const utterance = new SpeechSynthesisUtterance(parts[i]);
        if (voice) { utterance.voice = voice; utterance.lang = voice.lang; }
        utterance.rate = 0.9;
        utterance.pitch = 1.08;
        utterance.volume = mutedRef.current ? 0 : volumeRef.current;
        utterance.onend = () => resolve();
        utterance.onerror = () => resolve();
        cancelPlaybackRef.current = () => resolve();
        window.speechSynthesis.speak(utterance);
      });
    }
    syntheticRef.current = false;
  };

  const speak = useCallback(async (text: string) => {
    stop();
    const token = tokenRef.current;
    lastTextRef.current = text;
    const parts = splitIntoSpeechChunks(text);
    setChunks(parts);
    if (parts.length === 0 || modeRef.current === "none" || modeRef.current === "checking" && !browserSupported()) return;
    setNeedsGesture(false);
    setSpeaking(true);
    startLevelLoop();
    let reached = 0;
    try {
      if (modeRef.current === "natural") {
        const controller = new AbortController();
        abortRef.current = controller;
        let next = fetchChunk(parts[0], controller.signal);
        next.catch(() => undefined);
        for (let i = 0; i < parts.length; i += 1) {
          if (token !== tokenRef.current) return;
          reached = i;
          setLoading(true);
          const blob = await next;
          if (token !== tokenRef.current) return;
          setLoading(false);
          if (i + 1 < parts.length) { next = fetchChunk(parts[i + 1], controller.signal); next.catch(() => undefined); }
          setActiveChunk(i);
          await playBlob(blob);
        }
        failuresRef.current = 0;
      } else {
        await speakBrowser(parts, 0, token);
      }
    } catch (error) {
      if (token !== tokenRef.current) return;
      if (error instanceof DOMException && error.name === "NotAllowedError") {
        // The browser blocked autoplay: ask for one tap instead of failing silently.
        setNeedsGesture(true);
      } else if (modeRef.current === "natural") {
        failuresRef.current += 1;
        if (failuresRef.current >= 2) setMode(browserSupported() ? "browser" : "none");
        await speakBrowser(parts, reached, token);
      }
    } finally {
      if (token === tokenRef.current) {
        syntheticRef.current = false;
        stopLevelLoop();
        setSpeaking(false);
        setLoading(false);
        setActiveChunk(-1);
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sessionId, stop]);

  const replay = useCallback(() => { if (lastTextRef.current) void speak(lastTextRef.current); }, [speak]);
  const testVoice = useCallback(() => speak(TEST_PHRASE), [speak]);

  useEffect(() => () => {
    tokenRef.current += 1;
    abortRef.current?.abort();
    cancelAnimationFrame(rafRef.current);
    audioRef.current?.pause();
    if (urlRef.current) URL.revokeObjectURL(urlRef.current);
    if (typeof window !== "undefined") window.speechSynthesis?.cancel();
    void ctxRef.current?.close().catch(() => undefined);
  }, []);

  return { mode, stt, speaking, loading, muted, setMuted, volume, setVolume, chunks, activeChunk, level, levelRef, needsGesture, speak, stop, replay, testVoice };
}
