import React, { useEffect, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ArrowLeft, ArrowRight, Keyboard, Mic, MicOff, RotateCcw, Volume2 } from 'lucide-react';
import { AuroraBloom } from '@/src/components/AuroraBloom';
import { BrandLogo } from '@/src/components/BrandLogo';
import { Button } from '@/src/components/ui/button';
import { useApp } from '@/src/context/AppContext';
import { COPY, LANGUAGE_OPTIONS } from '@/src/i18n/translations';
import { LANGUAGE_TO_SARVAM_LOCALE, sarvamClient } from '@/src/services/sarvam';
import type { AuroraBloomState } from '@/src/theme/tokens';
import { cn } from '@/src/lib/utils';

export const VoiceAssistantPage: React.FC = () => {
  const navigate = useNavigate();
  const { language, setLanguage, accessibility, setDraft, isDemoMode } = useApp();
  const copy = COPY[language];

  const [bloomState, setBloomState] = useState<AuroraBloomState>('idle');
  const [audioLevel, setAudioLevel] = useState(0.24);
  const [micConnected, setMicConnected] = useState(false);
  const [statusMessage, setStatusMessage] = useState<string>(
    isDemoMode
      ? 'Tap the microphone to try a sample voice walkthrough.'
      : 'Tap the microphone to check audio input, or switch to text to describe your issue.'
  );
  const [transcript, setTranscript] = useState<string>('');
  const [liveFallbackVisible, setLiveFallbackVisible] = useState(false);

  const streamRef = useRef<MediaStream | null>(null);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const rafRef = useRef<number | null>(null);
  const simIntervalRef = useRef<number | null>(null);

  const activeLanguageLabel =
    LANGUAGE_OPTIONS.find((opt) => opt.code === language)?.nativeName || 'English';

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
      streamRef.current.getTracks().forEach((t) => t.stop());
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
      stopAudioEngine();
    };
  }, []);

  const startListening = async () => {
    stopAudioEngine();
    setLiveFallbackVisible(false);
    setBloomState('listening');

    try {
      if (navigator.mediaDevices && navigator.mediaDevices.getUserMedia) {
        const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
        streamRef.current = stream;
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
        setStatusMessage('Listening to your microphone. Tap again when you finish speaking.');

        const tick = () => {
          analyser.getByteTimeDomainData(dataArray);
          let sumSquares = 0;
          for (let i = 0; i < dataArray.length; i++) {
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
      setStatusMessage(
        'Demo Mode — microphone unavailable; tap stop to view a sample walkthrough transcript.'
      );
      simIntervalRef.current = window.setInterval(() => {
        setAudioLevel(0.28 + Math.random() * 0.48);
      }, 180);
    } else {
      setBloomState('idle');
      setLiveFallbackVisible(true);
      setStatusMessage(
        'Microphone access is unavailable on this device. Retry microphone access or continue with text.'
      );
    }
  };

  const handleToggleMic = async () => {
    if (bloomState === 'listening') {
      stopAudioEngine();

      if (isDemoMode) {
        setBloomState('processing');
        setStatusMessage('Preparing a sample demo transcript...');
        const locale = LANGUAGE_TO_SARVAM_LOCALE[language];
        const result = await sarvamClient.transcribeSpeech({ locale });
        window.setTimeout(() => {
          setTranscript(result.transcript);
          setDraft((prev) => ({ ...prev, issueText: result.transcript }));
          setBloomState('completed');
          setStatusMessage('Demo Mode sample transcript ready for review.');
        }, accessibility.reducedMotion ? 350 : 800);
      } else {
        setBloomState('idle');
        setLiveFallbackVisible(true);
        setStatusMessage(
          'Live voice transcription is not available yet. Please type your issue on Home or continue to Evidence.'
        );
      }
    } else {
      await startListening();
    }
  };

  const handleRetryVoice = () => {
    stopAudioEngine();
    setTranscript('');
    setLiveFallbackVisible(false);
    setBloomState('idle');
    setAudioLevel(0.24);
    setStatusMessage(
      isDemoMode
        ? 'Tap the microphone to try a sample voice walkthrough.'
        : 'Tap the microphone to check audio input, or switch to text to describe your issue.'
    );
  };

  const stateLabelMap: Record<AuroraBloomState, string> = {
    idle: 'Ready to listen',
    listening: 'Listening',
    processing: 'Processing your request',
    speaking: 'Speaking',
    completed: 'Ready for review',
  };

  const promptByState: Record<AuroraBloomState, string> = {
    idle: copy.voice.idlePrompt,
    listening: copy.voice.listeningPrompt,
    processing: copy.voice.processingPrompt,
    speaking: copy.voice.speakingPrompt,
    completed: 'Ready for review.',
  };

  return (
    <div className="min-h-dvh bg-[#171226] text-white flex flex-col justify-between relative overflow-x-clip">
      {/* Subtle Midnight Radial Glow */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute top-1/3 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[520px] max-w-[100vw] h-[520px] rounded-full opacity-40 blur-3xl"
        style={{
          background:
            'radial-gradient(circle, rgba(104,80,197,0.55) 0%, rgba(197,181,255,0.2) 45%, rgba(23,18,38,0) 72%)',
        }}
      />

      {/* Top Bar */}
      <header className="relative z-10 max-w-4xl w-full mx-auto px-3 sm:px-6 h-16 flex items-center justify-between gap-2 sm:gap-4 pt-safe">
        <Link
          to="/app"
          aria-label="Back to workspace home"
          className="min-h-[44px] min-w-[44px] -ml-1 px-2 sm:px-2.5 rounded-xl inline-flex items-center justify-center sm:justify-start gap-2 text-sm text-[#C5B5FF] hover:text-white hover:bg-white/8 transition-colors shrink-0"
        >
          <ArrowLeft className="w-4 h-4" />
          <span className="hidden sm:inline">Home</span>
        </Link>

        <BrandLogo variant="compact" theme="midnight" size="sm" />

        {/* Language Indicator Switcher */}
        <div
          role="group"
          aria-label="Voice language selector"
          className="flex items-center gap-0.5 sm:gap-1 p-1 rounded-xl bg-white/8 border border-white/10 shrink-0"
        >
          {LANGUAGE_OPTIONS.map((opt) => (
            <button
              key={opt.code}
              type="button"
              aria-pressed={language === opt.code}
              onClick={() => setLanguage(opt.code)}
              className={cn(
                'min-h-[36px] px-1.5 sm:px-2.5 rounded-lg text-[11px] sm:text-xs font-medium transition-colors cursor-pointer whitespace-nowrap',
                language === opt.code
                  ? 'bg-[#6850C5] text-white'
                  : 'text-[#C5B5FF]/80 hover:text-white'
              )}
            >
              {opt.code === 'en' ? 'EN' : opt.nativeName}
            </button>
          ))}
        </div>
      </header>

      {/* Center Immersive Aurora Bloom Stage */}
      <main className="relative z-10 flex-1 flex flex-col items-center justify-center px-4 sm:px-6 py-6 max-w-2xl w-full mx-auto text-center">
        <p className="text-xs font-medium text-[#C5B5FF]/90">
          {activeLanguageLabel} · {stateLabelMap[bloomState]}
          {micConnected
            ? ' · Microphone active'
            : isDemoMode
              ? ' · Demo Mode'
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

        {/* Demo Mode Sample Transcript Card */}
        {isDemoMode && transcript && (
          <div className="mt-5 w-full rounded-2xl bg-white/8 border border-white/14 p-5 text-left space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[#C5B5FF]">
              <span className="flex items-center gap-1.5 font-medium">
                <Volume2 className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Sample transcript</span>
              </span>
              <span className="text-[#C5B5FF]/75">Demo Mode</span>
            </div>
            <p className="text-sm sm:text-[15px] leading-relaxed text-white/95">“{transcript}”</p>
            <div className="pt-1 flex flex-wrap items-center justify-between gap-2">
              <Button
                type="button"
                size="sm"
                variant="outlineDark"
                onClick={handleRetryVoice}
              >
                <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Try Again</span>
              </Button>
              <Button
                type="button"
                size="sm"
                variant="primary"
                onClick={() => navigate('/app/evidence')}
              >
                <span>Add Evidence &amp; Continue</span>
                <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
              </Button>
            </div>
          </div>
        )}

        {/* Live Mode Honest Text Fallback */}
        {!isDemoMode && liveFallbackVisible && (
          <div className="mt-5 w-full rounded-2xl bg-white/8 border border-white/14 p-5 text-left space-y-3">
            <p className="text-xs font-medium text-[#C5B5FF]">Continue with text</p>
            <p className="text-sm leading-relaxed text-white/85">
              Voice-to-text transcription is coming soon for live accounts. You can retry microphone
              access, describe your issue in writing, or attach receipts right away.
            </p>
            <div className="pt-1 flex flex-wrap justify-end gap-2">
              <Button
                type="button"
                size="sm"
                variant="outlineDark"
                onClick={() => void startListening()}
              >
                <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Retry Mic</span>
              </Button>
              <Button
                type="button"
                size="sm"
                variant="outlineDark"
                onClick={() => navigate('/app')}
              >
                Write Issue on Home
              </Button>
              <Button
                type="button"
                size="sm"
                variant="primary"
                onClick={() => navigate('/app/evidence')}
              >
                <span>Add Evidence</span>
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
              navigate('/app');
            }}
            className="w-full px-3 sm:px-5 text-xs sm:text-sm"
          >
            <Keyboard className="w-4 h-4 shrink-0" />
            <span className="truncate">{copy.voice.switchToText}</span>
          </Button>

          <button
            type="button"
            onClick={handleToggleMic}
            aria-label={bloomState === 'listening' ? 'Stop listening' : 'Start listening'}
            className={cn(
              'w-16 h-16 rounded-full flex items-center justify-center transition-all shadow-[0_0_32px_rgba(104,80,197,0.5)] cursor-pointer active:scale-95 shrink-0 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#C5B5FF]',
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
              navigate('/app/evidence');
            }}
            className="w-full px-3 sm:px-5 text-xs sm:text-sm"
          >
            <span className="truncate">Evidence</span>
            <ArrowRight className="w-4 h-4 shrink-0" />
          </Button>
        </div>
      </footer>
    </div>
  );
};
