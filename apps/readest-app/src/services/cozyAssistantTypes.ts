// What the browser and the server tell each other about the AI assistant.

/** Longest selection that is sent: the assistant explains a passage, not the book. */
export const MAX_SHARED_LENGTH = 320;
export const MAX_QUESTION_LENGTH = 500;

export type AiKeyStatus = {
  /** False when this server cannot keep keys. */
  available: boolean;
  /** The last characters of the kept key; null without one. The key itself is never returned. */
  last4: string | null;
};

export type AssistantMode = 'explain' | 'translate' | 'chat';
export type AssistantQuestion = {
  mode: AssistantMode;
  word: string;
  question?: string;
  language?: string;
  history?: { role: 'user' | 'assistant'; text: string }[];
};

/** Why nothing was answered or kept: the gateway's reasons and our own. */
export type AssistantRefusal =
  | 'signed_out'
  | 'not_adult'
  | 'bad_request'
  | 'not_configured'
  | 'key'
  | 'quota'
  | 'model'
  | 'timeout'
  | 'unavailable';
