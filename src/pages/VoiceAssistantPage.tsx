import React, { useEffect, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  ArrowLeft,
  ArrowRight,
  Keyboard,
  Mic,
  MicOff,
  RotateCcw,
  Volume2,
} from 'lucide-react';
import { AuroraBloom } from '@/src/components/AuroraBloom';
import { BrandLogo } from '@/src/components/BrandLogo';
import { LanguageSelector } from '@/src/components/LanguageSelector';
import { Button } from '@/src/components/ui/button';
import { useApp } from '@/src/context/AppContext';
import { getLanguageDefinition } from '@/src/i18n/languages';
import { COPY, getTranslations } from '@/src/i18n/translations';
import {
  extensionForAudioMime,
  pickSupportedRecorderMimeType,
} from '@/src/lib/audioPlayback';
import {
  LANGUAGE_TO_SARVAM_LOCALE,
  SarvamClientError,
  sarvamClient,
} from '@/src/services/sarvam';
import type { AuroraBloomState } from '@/src/theme/tokens';
import { cn } from '@/src/lib/utils';

export const VoiceAssistantPage: React.FC = () => {
  const navigate = useNavigate();
  const { language, setLanguage, accessibility, privacy, setDraft, isDemoMode } = useApp();
  const copy = COPY[language];
  const t = getTranslations(language);

  const [bloomState, setBloomState] = useState<AuroraBloomState>('idle');
  const [audioLevel, setAudioLevel] = useState(0.24);
  const [micConnected, setMicConnected] = useState(false);
  const [customStatusMessage, setCustomStatusMessage] = useState<string | null>(null);
  const [transcript, setTranscript] = useState<string>('');
  const [liveFallbackVisible, setLiveFallbackVisible] = useState(false);
  const [voiceError, setVoiceError] = useState<string | null>(null);

  const streamRef = useRef<MediaStream | null>(null);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const rafRef = useRef<number | null>(null);
  const simIntervalRef = useRef<number | null>(null);

  const activeLanguageLabel = getLanguageDefinition(language).nativeName;
  const statusMessage =
    customStatusMessage ?? (isDemoMode ? t.voice.demoBanner : t.voice.readyPrompt);

  const stopAudioEngine = () => {
    if (rafRef.current !== null) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    if (simIntervalRef.current !== null) {
      window.clearInterval(simIntervalRef.current);
      simIntervalRef.current = null;
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((tr) => tr.stop());
      streamRef.current = null;
    }
    if (audioCtxRef.current) {
      audioCtxRef.current.close().catch(() => {});
      audioCtxRef.current = null;
    }
    setMicConnected(false);
  };

  useEffect(() => {
    return () => {
      if (recorderRef.current && recorderRef.current.state !== 'inactive') {
        recorderRef.current.onstop = null;
        recorderRef.current.stop();
      }
      stopAudioEngine();
      setTranscript('');
    };
  }, []);

  const startListening = async () => {
    stopAudioEngine();
    setLiveFallbackVisible(false);
    setVoiceError(null);
    setBloomState('listening');

    try {
      if (navigator.mediaDevices && navigator.mediaDevices.getUserMedia) {
        const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
        streamRef.current = stream;

        if (!isDemoMode && typeof MediaRecorder !== 'undefined') {
          const mimeType = pickSupportedRecorderMimeType();
          const recorder = mimeType
            ? new MediaRecorder(stream, { mimeType })
            : new MediaRecorder(stream);
          chunksRef.current = [];
          recorderRef.current = recorder;

          recorder.ondataavailable = (ev) => {
            if (ev.data && ev.data.size > 0) {
              chunksRef.current.push(ev.data);
            }
          };

          recorder.onstop = () => {
            const finalMime = recorder.mimeType || mimeType || 'audio/webm';
            const audioBlob = new Blob(chunksRef.current, { type: finalMime });
            chunksRef.current = [];
            stopAudioEngine();

            if (audioBlob.size < 256) {
              setBloomState('idle');
              setLiveFallbackVisible(true);
              setVoiceError(t.voice.sttUnavailableFallback);
              setCustomStatusMessage(null);
              return;
            }

            void (async () => {
              setBloomState('processing');
              setCustomStatusMessage(t.voice.processingPrompt);
              try {
                const locale = LANGUAGE_TO_SARVAM_LOCALE[language];
                const result = await sarvamClient.transcribeSpeechLive({
                  audioBlob,
                  locale,
                  filename: `voice-assistant.${extensionForAudioMime(finalMime)}`,
                });
                if (!result.transcript) {
                  setBloomState('idle');
                  setLiveFallbackVisible(true);
                  setVoiceError(t.voice.sttUnavailableFallback);
                  setCustomStatusMessage(null);
                  return;
                }
                setTranscript(result.transcript);
                if (privacy.keepVoiceTranscripts) {
                  setDraft((prev) => ({
                    ...prev,
                    issueText: result.transcript,
                    issueTextFromVoice: true,
                  }));
                }
                setBloomState('completed');
                setCustomStatusMessage(t.voice.completedPrompt);
              } catch (err) {
                setBloomState('idle');
                setLiveFallbackVisible(true);
                const msg =
                  err instanceof SarvamClientError ? err.message : t.voice.sttUnavailableFallback;
                setVoiceError(msg);
                setCustomStatusMessage(null);
              }
            })();
          };

          recorder.start();
        }

        const AudioCtx =
          window.AudioContext ||
          (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
        const ctx = new AudioCtx();
        audioCtxRef.current = ctx;

        const source = ctx.createMediaStreamSource(stream);
        const analyser = ctx.createAnalyser();
        analyser.fftSize = 256;
        source.connect(analyser);

        const dataArray = new Uint8Array(analyser.frequencyBinCount);
        setMicConnected(true);
        setCustomStatusMessage(t.voice.listeningPrompt);

        const tick = () => {
          analyser.getByteTimeDomainData(dataArray);
          let sumSquares = 0;
          for (let i = 0; i < dataArray.length; i += 1) {
            const norm = (dataArray[i] - 128) / 128;
            sumSquares += norm * norm;
          }
          const rms = Math.sqrt(sumSquares / dataArray.length);
          const scaled = Math.min(1, Math.max(0.08, rms * 4.5));
          setAudioLevel(scaled);
          rafRef.current = requestAnimationFrame(tick);
        };
        tick();
        return;
      }
    } catch {
      // Microphone permission declined or unavailable on this device
    }

    setMicConnected(false);
    if (isDemoMode) {
      setCustomStatusMessage(t.voice.demoBanner);
      simIntervalRef.current = window.setInterval(() => {
        setAudioLevel(0.28 + Math.random() * 0.48);
      }, 180);
    } else {
      setBloomState('idle');
      setLiveFallbackVisible(true);
      setCustomStatusMessage(t.voice.micUnavailableFallback);
    }
  };

  const handleToggleMic = async () => {
    if (bloomState === 'listening') {
      if (isDemoMode) {
        stopAudioEngine();
        setBloomState('processing');
        setCustomStatusMessage(t.voice.processingPrompt);
        const locale = LANGUAGE_TO_SARVAM_LOCALE[language];
        const result = await sarvamClient.transcribeSpeech({ locale });
        window.setTimeout(() => {
          setTranscript(result.transcript);
          if (privacy.keepVoiceTranscripts) {
            setDraft((prev) => ({
              ...prev,
              issueText: result.transcript,
              issueTextFromVoice: true,
            }));
          }
          setBloomState('completed');
          setCustomStatusMessage(t.voice.completedPrompt);
        }, accessibility.reducedMotion ? 350 : 800);
      } else {
        const rec = recorderRef.current;
        if (rec && rec.state !== 'inactive') {
          rec.stop();
        } else {
          stopAudioEngine();
          setBloomState('idle');
          setLiveFallbackVisible(true);
          setCustomStatusMessage(t.voice.micUnavailableFallback);
        }
      }
    } else {
      await startListening();
    }
  };

  const handleRetryVoice = () => {
    if (recorderRef.current && recorderRef.current.state !== 'inactive') {
      recorderRef.current.onstop = null;
      recorderRef.current.stop();
    }
    stopAudioEngine();
    setTranscript('');
    setVoiceError(null);
    setLiveFallbackVisible(false);
    setBloomState('idle');
    setAudioLevel(0.24);
    setCustomStatusMessage(null);
  };

  const handleContinueToIntake = () => {
    const cleaned = transcript.trim();
    if (cleaned && privacy.keepVoiceTranscripts) {
      setDraft((prev) => ({ ...prev, issueText: cleaned, issueTextFromVoice: true }));
    }
    setTranscript('');
    navigate('/app/intake', {
      state: {
        initialText: cleaned || undefined,
        mode: cleaned ? 'voice' : 'text',
      },
    });
  };

  const promptByState: Record<AuroraBloomState, string> = {
    idle: copy.voice.idlePrompt,
    listening: copy.voice.listeningPrompt,
    processing: copy.voice.processingPrompt,
    speaking: copy.voice.speakingPrompt,
    completed: t.voice.completedPrompt,
  };

  return (
    <div className="min-h-dvh bg-[#171226] text-white flex flex-col justify-between relative overflow-x-clip">
      {/* Subtle Midnight Radial Glow */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute top-1/3 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[520px] max-w-[100vw] h-[520px] rounded-full opacity-40 blur-3xl bg-radial from-[#6850C5]/55 via-[#C5B5FF]/20 to-transparent"
      />

      {/* Top Bar */}
      <header className="relative z-20 max-w-4xl w-full mx-auto px-3 sm:px-6 h-16 flex items-center justify-between gap-2 sm:gap-4 pt-safe">
        <Link
          to="/app"
          aria-label={t.nav.backToHome}
          className="min-h-[44px] min-w-[44px] -ml-1 px-2 sm:px-2.5 rounded-xl inline-flex items-center justify-center sm:justify-start gap-2 text-sm text-[#C5B5FF] hover:text-white hover:bg-white/8 transition-colors shrink-0"
        >
          <ArrowLeft className="w-4 h-4" />
          <span className="hidden sm:inline">{t.nav.home}</span>
        </Link>

        <BrandLogo variant="compact" theme="midnight" size="sm" />

        <LanguageSelector
          value={language}
          onChange={setLanguage}
          variant="compact"
          surface="midnight"
          align="right"
          testId="voice-language-selector"
        />
      </header>

      {/* Center Immersive Aurora Bloom Stage */}
      <main className="relative z-10 flex-1 flex flex-col items-center justify-center px-4 sm:px-6 py-6 max-w-2xl w-full mx-auto text-center">
        <p className="text-xs font-medium text-[#C5B5FF]/90">
          {activeLanguageLabel} · {t.voice.states[bloomState]}
          {micConnected
            ? ' · Mic'
            : isDemoMode
              ? ` · ${t.nav.demoMode}`
              : ''}
        </p>

        <div className="my-6 flex items-center justify-center min-h-[240px]">
          <AuroraBloom
            state={bloomState}
            audioLevel={audioLevel}
            size={240}
            surface="midnight"
            reducedMotion={accessibility.reducedMotion}
          />
        </div>

        <h1 className="text-xl sm:text-2xl font-semibold tracking-[-0.015em] text-white max-w-lg min-h-[2.25rem]">
          {promptByState[bloomState]}
        </h1>

        <p
          role="status"
          aria-live="polite"
          className="mt-2 text-xs sm:text-sm text-[#C5B5FF]/80 max-w-md min-h-[2.5rem] leading-relaxed"
        >
          {statusMessage}
        </p>

        {/* Editable Transcript Card (Live & Demo Mode) */}
        {transcript && (
          <div className="mt-5 w-full rounded-2xl bg-white/8 border border-white/14 p-5 text-left space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[#C5B5FF]">
              <span className="flex items-center gap-1.5 font-medium">
                <Volume2 className="w-3.5 h-3.5" aria-hidden="true" />
                <span>{t.voice.completedPrompt}</span>
              </span>
              {isDemoMode && <span className="text-[#C5B5FF]/75">{t.nav.demoMode}</span>}
            </div>
            <textarea
              aria-label={t.voice.completedPrompt}
              rows={3}
              value={transcript}
              onChange={(e) => setTranscript(e.target.value)}
              className="w-full rounded-xl bg-white/10 border border-white/15 px-3.5 py-2.5 text-base sm:text-[15px] text-white placeholder:text-white/50 focus:outline-none focus:border-[#C5B5FF]"
            />
            <div className="pt-1 flex flex-wrap items-center justify-between gap-2">
              <Button
                type="button"
                size="sm"
                variant="outlineDark"
                onClick={handleRetryVoice}
              >
                <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
                <span>{t.voice.retryRecording}</span>
              </Button>
              <Button
                type="button"
                size="sm"
                variant="primary"
                onClick={handleContinueToIntake}
              >
                <span>{t.voice.continueToIntake}</span>
                <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
              </Button>
            </div>
          </div>
        )}

        {/* Live Mode Calm Error / Text Fallback */}
        {!isDemoMode && !transcript && liveFallbackVisible && (
          <div className="mt-5 w-full rounded-2xl bg-white/8 border border-white/14 p-5 text-left space-y-3">
            <p className="text-xs font-medium text-[#C5B5FF]">{t.voice.useTextInstead}</p>
            <p className="text-sm leading-relaxed text-white/85">
              {voiceError || t.voice.micUnavailableFallback}
            </p>
            <div className="pt-1 flex flex-wrap justify-end gap-2">
              <Button
                type="button"
                size="sm"
                variant="outlineDark"
                onClick={() => void startListening()}
              >
                <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
                <span>{t.voice.retryRecording}</span>
              </Button>
              <Button
                type="button"
                size="sm"
                variant="primary"
                onClick={() => navigate('/app/intake', { state: { mode: 'text' } })}
              >
                <span>{t.voice.useTextInstead}</span>
                <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
              </Button>
            </div>
          </div>
        )}
      </main>

      {/* Thumb-Zone Bottom Controls */}
      <footer className="relative z-10 max-w-2xl w-full mx-auto px-4 sm:px-6 pb-8 pt-4 pb-safe">
        <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-3 sm:gap-6 max-w-md mx-auto">
          <Button
            type="button"
            variant="outlineDark"
            size="md"
            onClick={() => {
              stopAudioEngine();
              navigate('/app/intake', { state: { mode: 'text' } });
            }}
            className="w-full px-3 sm:px-5 text-xs sm:text-sm"
          >
            <Keyboard className="w-4 h-4 shrink-0" />
            <span className="truncate">{t.voice.useTextInstead}</span>
          </Button>

          <button
            type="button"
            disabled={bloomState === 'processing'}
            onClick={handleToggleMic}
            aria-label={bloomState === 'listening' ? t.voice.tapToStop : t.voice.tapToSpeak}
            className={cn(
              'w-16 h-16 rounded-full flex items-center justify-center transition-all shadow-[0_0_32px_rgba(104,80,197,0.5)] cursor-pointer active:scale-95 shrink-0 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#C5B5FF] disabled:opacity-60',
              bloomState === 'listening'
                ? 'bg-[#C5B5FF] text-[#171226]'
                : 'bg-[#6850C5] text-white hover:bg-[#7A62D6]'
            )}
          >
            {bloomState === 'listening' ? (
              <MicOff className="w-6 h-6" />
            ) : (
              <Mic className="w-6 h-6" />
            )}
          </button>

          <Button
            type="button"
            variant="outlineDark"
            size="md"
            onClick={() => {
              stopAudioEngine();
              handleContinueToIntake();
            }}
            className="w-full px-3 sm:px-5 text-xs sm:text-sm"
          >
            <span className="truncate">{t.nav.guidedIntake}</span>
            <ArrowRight className="w-4 h-4 shrink-0" />
          </Button>
        </div>
      </footer>
    </div>
  );
};
