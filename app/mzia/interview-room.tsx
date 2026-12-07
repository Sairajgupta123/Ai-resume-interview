"use client";

import "./mzia.css";
import { useCallback, useEffect, useMemo, useRef, useState, type RefObject } from "react";
import { MziaAvatar, type MziaState } from "./mzia-avatar";
import { Waveform } from "./waveform";
import { useMziaVoice } from "./use-mzia-voice";
import { useAnswerRecorder } from "./use-answer-recorder";
import { splitIntoSpeechChunks } from "@/lib/voice-policy.mjs";

export type RoomMessage = { role: "assistant" | "user"; content: string };

export type RoomProps = {
  sessionId: string;
  role: string;
  styleLabel: string;
  focus: string;
  history: RoomMessage[];
  seconds: number;
  limitSeconds: number;
  busy: boolean;
  terminalTurn: boolean;
  error: string;
  draft: string;
  setDraft: (value: string) => void;
  onSend: (answer: string) => void;
  onEnd: () => void;
  hints: { level: number; text: string }[];
  hintBusy: boolean;
  hintsLeftTotal: number | null;
  onHint: () => void;
  getStream: () => MediaStream | null;
  cameraOn: boolean;
  onReconnectCamera: () => void;
  recording: boolean;
  recordingSaved: boolean;
  uploadingRecording: boolean;
  onToggleRecording: () => void;
  /** True while the xAI realtime voice is connected; Mzia's own voice then stays quiet. */
  realtimeVoiceActive: boolean;
  onSwitchToClassic: () => void;
  remoteVideoRef: RefObject<HTMLVideoElement | null>;
  showRemote: boolean;
};

const formatClock = (total: number) => `${Math.floor(total / 60).toString().padStart(2, "0")}:${(total % 60).toString().padStart(2, "0")}`;

export function InterviewRoom(props: RoomProps) {
  const {
    sessionId, role, styleLabel, focus, history, seconds, limitSeconds, busy, terminalTurn, error, draft, setDraft,
    onSend, onEnd, hints, hintBusy, hintsLeftTotal, onHint, getStream, cameraOn, onReconnectCamera, recording,
    recordingSaved, uploadingRecording, onToggleRecording, realtimeVoiceActive, onSwitchToClassic, remoteVideoRef, showRemote
  } = props;

  const voice = useMziaVoice(sessionId, !realtimeVoiceActive);
  const recorder = useAnswerRecorder(sessionId, getStream);
  const [textMode, setTextMode] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const selfRef = useRef<HTMLVideoElement>(null);
  const spokenCountRef = useRef(0);
  const noLevelRef = useRef(0);

  const assistantMessages = useMemo(() => history.filter(message => message.role === "assistant"), [history]);
  const lastMessage = history[history.length - 1];
  const question = assistantMessages[assistantMessages.length - 1]?.content ?? "";
  const questionNumber = assistantMessages.length;
  const subtitleChunks = useMemo(() => splitIntoSpeechChunks(question), [question]);

  // Mzia speaks each new question once. A reload mid-interview replays the last one.
  useEffect(() => {
    if (realtimeVoiceActive || voice.mode === "checking") return;
    if (assistantMessages.length > spokenCountRef.current && lastMessage?.role === "assistant") {
      spokenCountRef.current = assistantMessages.length;
      void voice.speak(lastMessage.content);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [assistantMessages.length, lastMessage?.role, voice.mode, realtimeVoiceActive]);

  useEffect(() => {
    const stream = getStream();
    const video = selfRef.current;
    if (video && stream && video.srcObject !== stream) {
      video.srcObject = stream;
      void video.play().catch(() => undefined);
    }
  }, [cameraOn, getStream]);

  const state: MziaState = voice.speaking || voice.loading ? "speaking" : recorder.recording ? "listening" : busy || recorder.transcribing ? "thinking" : "idle";
  const canAnswer = !busy && !terminalTurn && !recorder.transcribing;
  const useVoiceAnswer = voice.stt && !textMode;

  const statusText = terminalTurn ? "Interview complete" : state === "speaking" ? "Mzia is speaking"
    : state === "listening" ? "Listening to your answer" : recorder.transcribing ? "Transcribing your answer…"
    : busy ? "Preparing your next question…" : "Your turn to answer";
  const statusKey = terminalTurn ? "idle" : state;

  const startAnswer = async () => { voice.stop(); await recorder.start(); };
  const finishAnswer = async () => {
    const text = await recorder.stopAndTranscribe();
    if (text) setDraft(draft.trim() ? `${draft.trim()} ${text}` : text);
  };
  const reRecord = () => { setDraft(""); void startAnswer(); };
  const send = () => { const answer = draft.trim(); if (answer && canAnswer) { onSend(answer); } };

  const confirmExit = () => {
    if (window.confirm("End the interview now and generate your report?")) onEnd();
  };

  const onKeyDown = useCallback((event: React.KeyboardEvent) => {
    if (event.key === "Escape") { if (menuOpen) setMenuOpen(false); else voice.stop(); }
  }, [menuOpen, voice]);

  const progress = Math.min(100, (seconds / limitSeconds) * 100);
  const showAnswerBox = textMode || !voice.stt || draft.length > 0 || recorder.transcribing;
  const voiceNote = voice.mode === "browser"
    ? "Natural voice is unavailable right now, so Mzia is using your browser's voice."
    : voice.mode === "none" ? "Audio is unavailable. Follow the subtitles and answer by typing." : "";

  return (
    <div className="mzia-room" role="region" aria-label="Interview with Mzia" onKeyDown={onKeyDown}>
      <div className="mzia-ambient" aria-hidden="true"><i /><i /><i /><i /><i /><i /><i /></div>
      <header className="mzia-top">
        <img className="mzia-logo" src="/images/logo-mark.png" alt="Mzobs" />
        <div className="mzia-top-title"><b>Interview with Mzia</b><small>{role} · {styleLabel}</small></div>
        <div className="mzia-progress" aria-label={`Time used ${formatClock(seconds)} of ${formatClock(limitSeconds)}`}>
          <div className="mzia-progress-bar"><span style={{ width: `${progress}%` }} /></div>
          <small>{formatClock(seconds)} / {formatClock(limitSeconds)}</small>
        </div>
        <button className="mzia-exit" onClick={confirmExit} disabled={busy}>Exit interview</button>
      </header>

      <main className="mzia-main">
        <section className="mzia-stage" aria-label="Mzia, your AI interviewer">
          <MziaAvatar state={state} level={voice.level} />
          <div className="mzia-self">
            {cameraOn ? <video ref={selfRef} autoPlay muted playsInline /> : <div className="mzia-self-off">Camera off</div>}
            <div className="mzia-self-label"><i />You</div>
          </div>
          {showRemote && <div className="mzia-remote"><video ref={remoteVideoRef} autoPlay playsInline /></div>}
        </section>

        <section className="mzia-panel" aria-label="Conversation">
          <div className="mzia-status" data-state={statusKey} role="status"><span className="mzia-dot" />{statusText}</div>
          <div className="mzia-meta">
            <span>Question {Math.max(1, questionNumber)}</span>
            {focus && <span>Topic: {focus}</span>}
            {recording && <span>● Recording</span>}
          </div>

          <div className="mzia-subtitle">
            <p aria-live="polite">
              {subtitleChunks.length === 0 ? "…" : subtitleChunks.map((chunk, index) => (
                <span key={`${questionNumber}-${index}`} className="mzia-chunk" data-active={voice.activeChunk === index} data-done={voice.activeChunk > index}>{chunk} </span>
              ))}
            </p>
            {voice.needsGesture && <p className="mzia-note"><button className="mzia-secondary" onClick={voice.replay}>▶ Tap to hear Mzia</button> Your browser blocked automatic audio.</p>}
            {voiceNote && <p className="mzia-note">{voiceNote}</p>}
          </div>

          <Waveform levelRef={recorder.recording ? recorder.levelRef : voice.speaking ? voice.levelRef : noLevelRef} active={recorder.recording || voice.speaking} color={recorder.recording ? "#ff9b9b" : "#9db4ff"} label={recorder.recording ? "Your voice" : "Mzia's voice"} />

          {hints.length > 0 && <div className="mzia-hints" aria-live="polite">{hints.map(item => <p key={item.level}><b>Hint {item.level}/3:</b> {item.text}</p>)}<small>Using hints lowers your final score slightly{hintsLeftTotal !== null ? ` · ${hintsLeftTotal} left in this interview` : ""}.</small></div>}

          {terminalTurn && <div className="mzia-closing"><b>Mzia has closed the interview.</b> Your answers are saved. End the interview to generate your report.</div>}

          {showAnswerBox && !terminalTurn && <div className="mzia-answer">
            <label htmlFor="mzia-answer-box">{useVoiceAnswer ? "Your answer (review before sending)" : "Type your answer"}</label>
            <textarea id="mzia-answer-box" value={draft} onChange={event => setDraft(event.target.value)} disabled={!canAnswer || recorder.recording}
              placeholder={recorder.transcribing ? "Transcribing…" : "Your answer appears here. You can edit it before sending."}
              onKeyDown={event => { if (event.key === "Enter" && !event.shiftKey) { event.preventDefault(); send(); } }} />
            <div className="mzia-answer-actions">
              <small>Enter to send · Shift + Enter for a new line</small>
              {useVoiceAnswer && draft && <button className="mzia-secondary" onClick={reRecord} disabled={!canAnswer}>Record again</button>}
              <button className="mzia-primary" onClick={send} disabled={!canAnswer || !draft.trim() || recorder.recording}>Send answer</button>
            </div>
          </div>}

          {(error || recorder.error) && <div className="mzia-error" role="alert">{recorder.error || error}{recorder.error && <> <button className="mzia-secondary" onClick={recorder.clearError}>Dismiss</button></>}</div>}
        </section>
      </main>

      <footer className="mzia-controls" aria-label="Interview controls">
        <button className="mzia-ctl" onClick={voice.replay} disabled={voice.speaking || !question || voice.mode === "none"} aria-label="Replay the question">↺ <span className="mzia-ctl-text">Replay</span></button>
        <button className="mzia-ctl" aria-pressed={voice.muted} onClick={() => voice.setMuted(!voice.muted)} aria-label={voice.muted ? "Unmute Mzia" : "Mute Mzia"}>{voice.muted ? "🔇" : "🔊"} <span className="mzia-ctl-text">{voice.muted ? "Unmute" : "Mute Mzia"}</span></button>
        <input className="mzia-volume" type="range" min="0" max="1" step="0.05" value={voice.volume} onChange={event => voice.setVolume(Number(event.target.value))} aria-label="Mzia volume" />

        {useVoiceAnswer ? (
          <button className="mzia-mic" data-recording={recorder.recording} disabled={!canAnswer && !recorder.recording}
            onClick={() => (recorder.recording ? void finishAnswer() : void startAnswer())}
            aria-label={recorder.recording ? "Stop and transcribe your answer" : "Start answering with your voice"}>
            {recorder.recording ? "■" : "🎙"}
          </button>
        ) : null}
        {recorder.recording && <span className="mzia-meta" aria-live="off"><span>{formatClock(recorder.seconds)}</span></span>}

        <button className="mzia-ctl" aria-pressed={textMode} onClick={() => setTextMode(value => !value)} disabled={!voice.stt}>⌨ <span className="mzia-ctl-text">{textMode || !voice.stt ? "Voice answer" : "Type instead"}</span></button>
        <button className="mzia-ctl" onClick={onHint} disabled={terminalTurn || busy || hintBusy || hints.length >= 3 || !sessionId}>💡 <span className="mzia-ctl-text">{hintBusy ? "Getting hint…" : hints.length >= 3 ? "No more hints" : hints.length ? "Next hint" : "Help me answer"}</span></button>

        <div className="mzia-menu">
          <button className="mzia-ctl" aria-haspopup="menu" aria-expanded={menuOpen} onClick={() => setMenuOpen(value => !value)}>⋯ <span className="mzia-ctl-text">More</span></button>
          {menuOpen && <div className="mzia-menu-list" role="menu">
            <button role="menuitem" onClick={() => { setMenuOpen(false); onReconnectCamera(); }}>{cameraOn ? "Reconnect camera" : "Enable camera & mic"}</button>
            <button role="menuitem" onClick={() => { setMenuOpen(false); onToggleRecording(); }} disabled={uploadingRecording || recordingSaved}>{recording ? "■ Stop & save recording" : recordingSaved ? "✓ Recording saved" : "● Start video recording"}</button>
            <button role="menuitem" onClick={() => { setMenuOpen(false); voice.stop(); onSwitchToClassic(); }}>Switch to text view</button>
            <button role="menuitem" onClick={() => { setMenuOpen(false); confirmExit(); }} disabled={busy}>End interview &amp; generate report</button>
          </div>}
        </div>
      </footer>
    </div>
  );
}
