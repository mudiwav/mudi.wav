"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { CONTACT, type Lang } from "@/lib/content";
import { t } from "@/lib/i18n";

/** Stornieren mit Rückfrage; der Server prüft die 24-Stunden-Regel erneut */
export function CancelBooking({ lang, token }: { lang: Lang; token: string }) {
  const router = useRouter();
  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const cancel = async () => {
    setBusy(true);
    setError(null);
    try {
      const res = await fetch(`/api/bookings/${token}/cancel`, { method: "POST" });
      const data = await res.json().catch(() => ({}));
      if (res.ok || data.result === "cancelled") { router.refresh(); return; }
      if (data.result === "tooLate") setError(t(lang, "mg.tooLate", { phone: CONTACT.phone }));
      else if (data.result === "past") setError(t(lang, "mg.past"));
      else if (res.status === 429) setError(t(lang, "bk.tooMany"));
      else setError(t(lang, "bk.error"));
    } catch {
      setError(t(lang, "bk.error"));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div>
      {!confirming ? (
        <div className="ticket__actions">
          <button type="button" className="btn btn--line" onClick={() => setConfirming(true)}>{t(lang, "mg.cancel")}</button>
        </div>
      ) : (
        <div role="alertdialog" aria-labelledby="cancel-q" style={{ marginTop: "1.8rem" }}>
          <p id="cancel-q">{t(lang, "mg.cancelConfirm")}</p>
          <div className="ticket__actions" style={{ marginTop: "1rem" }}>
            <button type="button" className="btn btn--solid" onClick={cancel} disabled={busy} aria-busy={busy} autoFocus>{t(lang, "mg.cancelYes")}</button>
            <button type="button" className="btn btn--line" onClick={() => setConfirming(false)} disabled={busy}>{t(lang, "mg.cancelNo")}</button>
          </div>
        </div>
      )}
      {error && <p className="alert" role="alert" style={{ marginTop: "1rem" }}>{error}</p>}
    </div>
  );
}
