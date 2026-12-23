"use client";

import { useRouter } from "next/navigation";
import { useId, useState } from "react";
import type { Lang } from "@/lib/content";
import { t } from "@/lib/i18n";

const MAX = 600;

/** Bewertung nach dem Termin: Sterne, optionaler Text, Einwilligung zur Veröffentlichung */
export function ReviewForm({ lang, token, author }: { lang: Lang; token: string; author: string }) {
  const router = useRouter();
  const id = useId();
  const [rating, setRating] = useState(0);
  const [text, setText] = useState("");
  const [consent, setConsent] = useState(false);
  const [errors, setErrors] = useState<{ rating?: boolean; consent?: boolean }>({});
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const submit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const errs = { rating: !rating, consent: !consent };
    setErrors(errs);
    if (errs.rating || errs.consent) return;
    setBusy(true);
    setError(null);
    try {
      const website = String(new FormData(e.currentTarget).get("website") ?? "");
      const res = await fetch(`/api/bookings/${token}/review`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ rating, text, consent, website }),
      });
      if (res.ok || res.status === 409) { router.refresh(); return; } // 409: schon bewertet – Seite zeigt den Stand
      setError(t(lang, res.status === 429 ? "bk.tooMany" : "bk.error"));
    } catch {
      setError(t(lang, "bk.error"));
    } finally {
      setBusy(false);
    }
  };

  return (
    <form className="review-form" onSubmit={submit} noValidate aria-labelledby={`${id}-t`}>
      <h2 className="review-form__title" id={`${id}-t`}>{t(lang, "rv.formTitle")}</h2>
      <p className="review-form__lead">{t(lang, "rv.formLead")}</p>
      <fieldset className="rate" aria-describedby={errors.rating ? `${id}-er` : undefined}>
        <legend>{t(lang, "rv.rating")}</legend>
        <div className="rate__stars">
          {[1, 2, 3, 4, 5].map((n) => (
            <label key={n} className={`rate__star${n <= rating ? " is-on" : ""}`}>
              <input type="radio" name="rating" value={n} checked={rating === n} onChange={() => { setRating(n); setErrors((x) => ({ ...x, rating: false })); }} />
              <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 2.8l2.75 5.9 6.45.75-4.78 4.4 1.27 6.37L12 17.02 6.3 20.22l1.28-6.37L2.8 9.45l6.45-.75z" /></svg>
              <span className="sr-only">{n === 1 ? t(lang, "rv.star1") : t(lang, "rv.starN", { n: String(n) })}</span>
            </label>
          ))}
        </div>
        {errors.rating && <p className="field__err" id={`${id}-er`}>{t(lang, "rv.errRating")}</p>}
      </fieldset>
      <div className="field">
        <label htmlFor={`${id}-x`}>{t(lang, "rv.text")}</label>
        <textarea id={`${id}-x`} maxLength={MAX} rows={4} value={text} onChange={(e) => setText(e.target.value)} aria-describedby={`${id}-c`} />
        <p className="review-form__count" id={`${id}-c`} aria-live="polite">{t(lang, "rv.left", { n: String(MAX - text.length) })}</p>
      </div>
      {/* Honeypot gegen Bots: für Menschen unsichtbar */}
      <div className="hp" aria-hidden="true"><label>Website<input name="website" tabIndex={-1} autoComplete="off" /></label></div>
      <label className="check" htmlFor={`${id}-ok`}>
        <input id={`${id}-ok`} type="checkbox" checked={consent} aria-invalid={errors.consent || undefined}
          onChange={(e) => { setConsent(e.target.checked); setErrors((x) => ({ ...x, consent: false })); }} />
        <span>{t(lang, "rv.consent", { a: author })}</span>
      </label>
      {errors.consent && <p className="field__err">{t(lang, "rv.errConsent")}</p>}
      <div className="ticket__actions">
        <button type="submit" className="btn btn--solid" disabled={busy} aria-busy={busy}>{t(lang, "rv.submit")}</button>
      </div>
      {error && <p className="alert" role="alert">{error}</p>}
    </form>
  );
}
