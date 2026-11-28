"use client";

import { useSyncExternalStore } from "react";
import { readConsent, setConsent, subscribeConsent } from "@/lib/consent";

/**
 * The cookie banner. Phones: a full-width strip pinned to the bottom, over the map's
 * bottom sheet until answered. Desktop: a card in the bottom-right corner, clear of the
 * map panel on the left.
 *
 * Both buttons get equal weight: consent rules (GDPR, UK) don't allow "Decline" to be
 * the hard-to-find option.
 */
export default function CookieConsent() {
  // The page is static HTML, so the stored choice can only be read in the browser. On
  // the server snapshot we report "decided" so the banner never flashes in the HTML.
  const consent = useSyncExternalStore(subscribeConsent, readConsent, () => "denied");
  if (consent !== "unset") return null;

  return (
    <div
      role="dialog"
      aria-label="Cookie consent"
      className="fixed inset-x-0 bottom-0 z-50 border-t-4 border-ink bg-white px-4 pt-4
                 pb-[max(1rem,env(safe-area-inset-bottom))] shadow-[0_-4px_0_var(--color-ink)]
                 sm:inset-x-auto sm:bottom-4 sm:right-4 sm:w-[23rem] sm:border-[3px]
                 sm:pb-4 sm:shadow-[6px_6px_0_var(--color-ink)]"
    >
      <p className="font-display text-2xl uppercase leading-none">Cookies? Just one kind.</p>
      <p className="mt-2 text-[13px] leading-snug text-neutral-700">
        We&apos;d like to count visits with Google Analytics, so we know which towns
        you&apos;re picking on. No ads, no selling your data. Your call.
      </p>
      <div className="mt-3 grid grid-cols-2 gap-2">
        <button
          onClick={() => setConsent("denied")}
          className="min-h-11 border-[3px] border-ink bg-white px-3 text-sm font-extrabold
                     hover:bg-newsprint"
        >
          No thanks
        </button>
        <button
          onClick={() => setConsent("granted")}
          className="min-h-11 border-[3px] border-ink bg-taxi px-3 text-sm font-extrabold
                     hover:bg-[#ffdc3d]"
        >
          Sure, count me
        </button>
      </div>
    </div>
  );
}
