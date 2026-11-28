/**
 * Cookie consent, wired to Google Consent Mode. The layout's GTM loader sets the
 * default (everything denied unless a stored "granted" says otherwise) before GTM
 * loads; this module records the visitor's choice and tells GTM about changes. GA4 tags
 * in GTM honour analytics_storage on their own, so no tag needs consent logic.
 */

export const CONSENT_KEY = "asbigas-consent";
const CHANGE_EVENT = "asbigas-consent-change";

export type Consent = "granted" | "denied" | "unset";

/** Google's gtag shim: Consent Mode commands must be pushed as an `arguments` object. */
function gtag(...args: unknown[]): void {
  void args; // Typed for callers only; GTM needs the raw `arguments` object below.
  window.dataLayer ??= [];
  // eslint-disable-next-line prefer-rest-params
  window.dataLayer.push(arguments);
}

export function readConsent(): Consent {
  try {
    const v = localStorage.getItem(CONSENT_KEY);
    return v === "granted" || v === "denied" ? v : "unset";
  } catch {
    // Storage blocked (some private modes). Treat as undecided; the banner reappears.
    return "unset";
  }
}

export function setConsent(choice: "granted" | "denied"): void {
  try {
    localStorage.setItem(CONSENT_KEY, choice);
  } catch {
    // Can't remember it, but still honour it for this visit.
  }
  gtag("consent", "update", { analytics_storage: choice });
  window.dispatchEvent(new Event(CHANGE_EVENT));
}

/** Forget the choice so the banner asks again (the "Cookie settings" link). */
export function resetConsent(): void {
  try {
    localStorage.removeItem(CONSENT_KEY);
  } catch {
    // Nothing stored to forget.
  }
  window.dispatchEvent(new Event(CHANGE_EVENT));
}

export function subscribeConsent(onChange: () => void): () => void {
  window.addEventListener(CHANGE_EVENT, onChange);
  window.addEventListener("storage", onChange);
  return () => {
    window.removeEventListener(CHANGE_EVENT, onChange);
    window.removeEventListener("storage", onChange);
  };
}
