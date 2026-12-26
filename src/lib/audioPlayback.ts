/**
 * Browser audio playback & MediaRecorder helpers for multilingual voice intake.
 * Keeps binary/data-URI encoding details isolated outside consumer page components.
 */

export interface AudioPlaybackHandle {
  stop: () => void;
}

export function playEncodedAudio(params: {
  encodedPayload: string;
  contentType: string;
  onEnded?: () => void;
  onError?: () => void;
}): AudioPlaybackHandle {
  const mime = params.contentType || 'audio/wav';
  const dataUri = `data:${mime};base64,${params.encodedPayload}`;
  const audio = new Audio(dataUri);

  audio.onended = () => {
    params.onEnded?.();
  };
  audio.onerror = () => {
    params.onError?.();
  };

  void audio.play().catch(() => {
    params.onError?.();
  });

  return {
    stop: () => {
      try {
        audio.pause();
        audio.currentTime = 0;
      } catch {
        // Ignore cleanup errors
      }
    },
  };
}

export function pickSupportedRecorderMimeType(): string {
  if (typeof MediaRecorder === 'undefined') return '';
  const candidates = [
    'audio/webm;codecs=opus',
    'audio/webm',
    'audio/ogg;codecs=opus',
    'audio/mp4',
  ];
  for (const candidate of candidates) {
    if (MediaRecorder.isTypeSupported(candidate)) {
      return candidate;
    }
  }
  return '';
}

export function extensionForAudioMime(mimeType: string): string {
  if (mimeType.includes('ogg')) return 'ogg';
  if (mimeType.includes('mp4') || mimeType.includes('m4a')) return 'm4a';
  if (mimeType.includes('wav')) return 'wav';
  if (mimeType.includes('mpeg') || mimeType.includes('mp3')) return 'mp3';
  return 'webm';
}
