declare global {
  interface Window {
    // Holds plain event objects and, for gtag commands, `arguments` objects.
    dataLayer?: unknown[];
  }
}

/**
 * Pushes an event to Google Tag Manager's data layer. GTM decides what, if anything, to
 * send on (for example a GA4 event tag triggered by the event name), and Consent Mode
 * decides whether that may use cookies. Harmless if GTM is blocked.
 */
export function track(event: string, params: Record<string, unknown> = {}): void {
  if (typeof window === "undefined") return;
  window.dataLayer ??= [];
  window.dataLayer.push({ event, ...params });
}
