declare global {
  interface Window {
    dataLayer?: Record<string, unknown>[];
  }
}

/**
 * Pushes an event to Google Tag Manager's data layer. GTM decides what, if anything, to
 * send on (for example a GA4 event tag triggered by the event name). A no-op until GTM
 * has loaded, and harmless if it is blocked.
 */
export function track(event: string, params: Record<string, unknown> = {}): void {
  if (typeof window === "undefined") return;
  window.dataLayer ??= [];
  window.dataLayer.push({ event, ...params });
}
