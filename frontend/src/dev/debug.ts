/** Error capture for the ?debug=1 overlay. Installed at startup; keeps the last 20 errors in memory only. */
export interface CapturedError { at: string; message: string }

const errors: CapturedError[] = [];
const listeners = new Set<() => void>();

function push(message: string): void {
  errors.unshift({ at: new Date().toISOString().slice(11, 19), message: message.slice(0, 300) });
  errors.length = Math.min(errors.length, 20);
  listeners.forEach((l) => l());
}

export function installErrorCapture(): void {
  window.addEventListener('error', (e) => push(`${e.message} @ ${e.filename?.split('/').pop() ?? ''}:${e.lineno ?? ''}`));
  window.addEventListener('unhandledrejection', (e) => push(`Unhandled: ${String((e.reason as Error)?.message ?? e.reason)}`));
}

export function capturedErrors(): CapturedError[] {
  return errors;
}

export function onErrors(fn: () => void): () => void {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

const KEY = 'system.debug';

/** ?debug=1 turns the overlay on for this tab; ?debug=0 turns it off. */
export function debugEnabled(): boolean {
  const q = new URLSearchParams(window.location.search).get('debug');
  try {
    if (q === '1') sessionStorage.setItem(KEY, '1');
    if (q === '0') sessionStorage.removeItem(KEY);
    return sessionStorage.getItem(KEY) === '1';
  } catch {
    return q === '1';
  }
}
