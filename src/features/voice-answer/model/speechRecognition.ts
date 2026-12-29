interface RecognitionResultEvent {
  resultIndex: number;
  results: ArrayLike<ArrayLike<{ transcript: string }> & { isFinal: boolean }>;
}

export interface Recognition {
  lang: string;
  continuous: boolean;
  onstart: (() => void) | null;
  onresult: ((event: RecognitionResultEvent) => void) | null;
  onerror: ((event: { error: string }) => void) | null;
  onend: (() => void) | null;
  start(): void;
  stop(): void;
  abort(): void;
}

const speechWindow = window as Window & {
  SpeechRecognition?: new () => Recognition;
  webkitSpeechRecognition?: new () => Recognition;
};
const RecognitionConstructor =
  speechWindow.SpeechRecognition ?? speechWindow.webkitSpeechRecognition;
export const speechRecognitionAvailable =
  window.isSecureContext && Boolean(RecognitionConstructor);

export function createSpeechRecognition() {
  return speechRecognitionAvailable && RecognitionConstructor
    ? new RecognitionConstructor()
    : null;
}
