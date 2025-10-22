
export interface TranscriptMessage {
  id: string;
  speaker: 'user' | 'model';
  text: string;
  isFinal: boolean;
}

export enum SessionStatus {
  IDLE = 'IDLE',
  CONNECTING = 'CONNECTING',
  LISTENING = 'LISTENING',
  PROCESSING = 'PROCESSING',
  SPEAKING = 'SPEAKING',
  ERROR = 'ERROR',
}
