/** Provider-neutral boundary for a future shared Bible/eBook assistant. No network or persistence. */
export interface ReaderAssistantContext {
  version: 1;
  source: 'ebook' | 'bible';
  documentId: string;
  title?: string;
  chapter?: string;
  location?: string;
  paragraph?: string;
  selection?: string;
}

export interface ReaderAssistantRequest {
  context: ReaderAssistantContext;
  action: 'explain' | 'translate' | 'ask' | 'summarize';
  question: string;
  targetLanguage?: string;
  history?: ReadonlyArray<{ role: 'user' | 'assistant'; text: string }>;
  conversationId?: string;
}

export interface ReaderAssistantResponse {
  answer: string;
  conversationId?: string;
}

export interface ReaderAssistantAdapter {
  ask(request: ReaderAssistantRequest, signal?: AbortSignal): Promise<ReaderAssistantResponse>;
}

/** Host must explicitly supply a provider and obtain consent before sending text. */
export const createReaderAssistant = (adapter: ReaderAssistantAdapter) => ({
  ask(request: ReaderAssistantRequest, consent: boolean, signal?: AbortSignal) {
    if (!consent) return Promise.reject(new Error('Assistant content sharing requires consent'));
    return adapter.ask(request, signal);
  },
});

/**
 * Off while the panel can only frame LinFamily, which the reader's cross-origin isolation
 * blocks: it opened blank. Temporary: the built-in assistant replaces the panel.
 */
export const READER_ASSISTANT_ENABLED: boolean = false;

/** In-process handoff from the selection toolbar. No document data leaves the browser here. */
export const READER_ASSISTANT_SELECTION = 'reader-assistant-selection';

export interface ReaderAssistantSelection {
  bookKey: string;
  text: string;
  location?: string;
}
