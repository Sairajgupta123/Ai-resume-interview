"use client";

import "./mzia.css";
import { useCallback, useEffect, useRef, useState } from "react";
import { MziaAvatar } from "./mzia-avatar";
import { Waveform } from "./waveform";
import { useMziaVoice } from "./use-mzia-voice";

type Props = {
  sessionId: string;
  role: string;
  styleLabel: string;
  skills: string[];
};

// "Meet Mzia": introduces the interviewer, explains what will be assessed and lets the
// candidate test the speaker and microphone before the interview begins.
export function PreInterviewCheck({ sessionId, role, styleLabel, skills }: Props) {
  const voice = useMziaVoice(sessionId, Boolean(sessionId));
  const [micOn, setMicOn] = useState(false);
  const [micError, setMicError] = useState("");
  const [heard, setHeard] = useState(false);
  const [micWorks, setMicWorks] = useState(false);
  const micLevelRef = useRef(0);
  const streamRef = useRef<MediaStream | null>(null);
  const ctxRef = useRef<AudioContext | null>(null);
  const rafRef = useRef(0);
  const peakRef = useRef(0);

  const stopMic = useCallback(() => {
    cancelAnimationFrame(rafRef.current);
    streamRef.current?.getTracks().forEach(track => track.stop());
    streamRef.current = null;
    void ctxRef.current?.close().catch(() => undefined);
    ctxRef.current = null;
    micLevelRef.current = 0;
    setMicOn(false);
  }, []);

  const startMic = async () => {
    setMicError("");
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true } });
      streamRef.current = stream;
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      const ctx = new AudioCtx();
      ctxRef.current = ctx;
      const analyser = ctx.createAnalyser();
      analyser.fftSize = 512;
      ctx.createMediaStreamSource(stream).connect(analyser);
      const buffer = new Uint8Array(analyser.fftSize);
      peakRef.current = 0;
      const tick = () => {
        analyser.getByteTimeDomainData(buffer);
        let sum = 0;
        for (let i = 0; i < buffer.length; i += 1) { const v = (buffer[i] - 128) / 128; sum += v * v; }
        const level = Math.min(1, Math.sqrt(sum / buffer.length) * 5);
        micLevelRef.current = micLevelRef.current * 0.6 + level * 0.4;
        peakRef.current = Math.max(peakRef.current, level);
        if (peakRef.current > 0.12) setMicWorks(true);
        rafRef.current = requestAnimationFrame(tick);
      };
      rafRef.current = requestAnimationFrame(tick);
      setMicOn(true);
    } catch {
      setMicError("We could not access your microphone. Allow microphone access in your browser, or continue and type your answers.");
    }
  };

  useEffect(() => stopMic, [stopMic]);

  const state = voice.speaking || voice.loading ? "speaking" : "idle";
  const quality = voice.mode === "natural" ? "Natural voice ready" : voice.mode === "browser" ? "Using your browser's voice" : voice.mode === "none" ? "Audio unavailable (subtitles and typing only)" : "Checking audio…";

  return (
    <div className="mzia-check" aria-label="Meet Mzia and check your audio">
      <MziaAvatar state={state} level={voice.level} />
      <div>
        <h3>Meet Mzia, your AI interviewer</h3>
        <p>Mzia will speak each question, show subtitles, and listen while you answer. You can answer by voice or by typing at any time.</p>
        <div className="mzia-check-grid">
          <span>Role: {role || "—"}</span>
          <span>Style: {styleLabel}</span>
          <span>About 15 minutes</span>
          {skills.slice(0, 6).map(skill => <span key={skill}>{skill}</span>)}
        </div>
        <div className="mzia-check-actions">
          <button type="button" onClick={() => { setHeard(false); void voice.testVoice(); }} disabled={voice.speaking || voice.mode === "none"}>🔊 Test Mzia&apos;s voice</button>
          <button type="button" onClick={() => (micOn ? stopMic() : void startMic())}>{micOn ? "■ Stop microphone test" : "🎙 Test my microphone"}</button>
        </div>
        <Waveform levelRef={micOn ? micLevelRef : voice.levelRef} active={micOn || voice.speaking} color="#5f7fd6" label="Audio level" />
        <p className="mzia-hint-text" role="status">{quality}.{micOn ? " Say a few words; the bars should move." : ""}</p>
        {micError && <p className="mzia-hint-text" role="alert" style={{ color: "#b42318" }}>{micError}</p>}
        <label className="mzia-confirm"><input type="checkbox" checked={heard} onChange={event => setHeard(event.target.checked)} /> I can hear Mzia clearly</label>
        <label className="mzia-confirm"><input type="checkbox" checked={micWorks} onChange={event => setMicWorks(event.target.checked)} /> My microphone works</label>
      </div>
    </div>
  );
}
