"use client";

import { useState, type FormEvent } from "react";
import { track } from "@/lib/track";

// Web3Forms access keys are public by design: they only allow sending to the inbox
// registered for the key, so it is safe in client code.
const ACCESS_KEY = "83812613-97c6-47ba-b852-ee0979cecff9";

type Status = { kind: "idle" | "sending" | "sent" } | { kind: "error"; message: string };

const field =
  "mt-1 block w-full border-[3px] border-ink bg-white px-3 py-2 text-base outline-none focus:bg-newsprint focus:shadow-[4px_4px_0_var(--color-ink)]";
const label = "block text-xs font-extrabold uppercase tracking-[0.12em]";

/** The contact form. Posts to Web3Forms in the background so people stay on the page. */
export default function ContactForm() {
  const [status, setStatus] = useState<Status>({ kind: "idle" });

  async function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = e.currentTarget;
    const data = Object.fromEntries(new FormData(form));
    setStatus({ kind: "sending" });
    try {
      const res = await fetch("https://api.web3forms.com/submit", {
        method: "POST",
        headers: { "Content-Type": "application/json", Accept: "application/json" },
        body: JSON.stringify({
          ...data,
          access_key: ACCESS_KEY,
          subject: `As Big As: ${data.topic || "Message"} from ${data.name}`,
          from_name: "As Big As contact form",
        }),
      });
      const json = (await res.json().catch(() => ({}))) as { success?: boolean; message?: string };
      if (!res.ok || !json.success) throw new Error(json.message || "The message didn't go through.");
      form.reset();
      setStatus({ kind: "sent" });
      track("contact_submitted", { topic: data.topic });
    } catch (err) {
      setStatus({ kind: "error", message: err instanceof Error ? err.message : "Something went wrong." });
    }
  }

  if (status.kind === "sent") {
    return (
      <div role="status" className="border-[3px] border-ink bg-taxi p-5 shadow-[6px_6px_0_var(--color-ink)]">
        <p className="font-display text-3xl uppercase leading-none">Got it!</p>
        <p className="mt-2">Your message is in. If you asked something, we&apos;ll reply to the email you gave.</p>
        <button
          onClick={() => setStatus({ kind: "idle" })}
          className="mt-4 text-sm font-bold underline"
        >
          Send another
        </button>
      </div>
    );
  }

  const sending = status.kind === "sending";
  return (
    <form onSubmit={onSubmit} className="space-y-4">
      {/* Honeypot: hidden from people, filled in by bots, rejected by Web3Forms. */}
      <input type="checkbox" name="botcheck" className="hidden" tabIndex={-1} autoComplete="off" aria-hidden="true" />

      <div className="grid gap-4 sm:grid-cols-2">
        <label className={label}>
          Name
          <input name="name" required autoComplete="name" maxLength={100} className={field} />
        </label>
        <label className={label}>
          Email
          <input name="email" type="email" required autoComplete="email" maxLength={200} className={field} />
        </label>
      </div>

      <label className={label}>
        What&apos;s it about?
        <select name="topic" defaultValue="Hello" className={field}>
          <option>Hello</option>
          <option>A number looks wrong</option>
          <option>Add a city or country</option>
          <option>Press</option>
          <option>Something else</option>
        </select>
      </label>

      <label className={label}>
        Message
        <textarea name="message" required rows={6} maxLength={5000} className={`${field} resize-y`} />
      </label>

      {status.kind === "error" && (
        <p role="alert" className="border-[3px] border-ink bg-extra px-3 py-2 font-bold text-white">
          {status.message} Try again in a moment.
        </p>
      )}

      <button
        type="submit"
        disabled={sending}
        className="border-[3px] border-ink bg-extra px-5 py-2.5 font-display text-xl uppercase text-white
                   shadow-[4px_4px_0_var(--color-ink)] transition-transform active:translate-x-1 active:translate-y-1
                   active:shadow-none disabled:opacity-60"
      >
        {sending ? "Sending…" : "Send it"}
      </button>
    </form>
  );
}
