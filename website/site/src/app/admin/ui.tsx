"use client";

import { startTransition, useActionState, useRef, useState } from "react";
import { useFormStatus } from "react-dom";
import { createClosure, login, sendTestMail, type FormState } from "./actions";

function Submit({ children, className = "btn btn--solid" }: { children: React.ReactNode; className?: string }) {
  const { pending } = useFormStatus();
  return <button type="submit" className={className} disabled={pending} aria-busy={pending}>{pending ? "Bitte warten …" : children}</button>;
}

export function LoginForm({ demoHint }: { demoHint: boolean }) {
  const [state, action] = useActionState<FormState, FormData>(login, undefined);
  return (
    <form action={action} className="form admin-login">
      <div className="field">
        <label htmlFor="pw">Passwort</label>
        <input id="pw" name="password" type="password" autoComplete="current-password" required autoFocus aria-invalid={!!state?.error} />
      </div>
      {state?.error && <p className="alert" role="alert">{state.error}</p>}
      <Submit>Anmelden</Submit>
      {demoHint && <p className="muted" style={{ fontSize: ".8rem" }}>Entwicklungsmodus: Demo-Passwort „faden-demo“ (über ADMIN_PASSWORD änderbar).</p>}
    </form>
  );
}

/** Absenden erst nach Rückfrage */
export function ConfirmSubmit({ label, question, className = "admin-link admin-link--danger" }: { label: string; question: string; className?: string }) {
  const { pending } = useFormStatus();
  return (
    <button type="submit" className={className} disabled={pending}
      onClick={(e) => { if (!window.confirm(question)) e.preventDefault(); }}>
      {pending ? "…" : label}
    </button>
  );
}

export function ClosureForm({ today }: { today: string }) {
  const [allDay, setAllDay] = useState(true);
  const formRef = useRef<HTMLFormElement>(null);
  const [state, action, pending] = useActionState<FormState, FormData>(async (prev, fd) => {
    const res = await createClosure(prev, fd);
    if (res?.ok) { formRef.current?.reset(); setAllDay(true); }
    return res;
  }, undefined);
  // Eingaben bei Fehlern behalten: selbst absenden statt automatischem Formular-Reset
  const onSubmit = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    startTransition(() => action(fd));
  };
  return (
    <form ref={formRef} onSubmit={onSubmit} className="admin-form">
      <div className="field"><label htmlFor="c-from">Von</label><input id="c-from" name="from" type="date" min={today} required /></div>
      <div className="field"><label htmlFor="c-to">Bis (optional)</label><input id="c-to" name="to" type="date" min={today} /></div>
      <label className="check admin-form__wide" htmlFor="c-all">
        <input id="c-all" name="allDay" type="checkbox" checked={allDay} onChange={(e) => setAllDay(e.target.checked)} />
        <span>Ganztägig geschlossen</span>
      </label>
      {!allDay && (
        <>
          <div className="field"><label htmlFor="c-open">Geöffnet von</label><input id="c-open" name="open" type="time" step={900} required /></div>
          <div className="field"><label htmlFor="c-close">bis</label><input id="c-close" name="close" type="time" step={900} required /></div>
        </>
      )}
      <div className="field"><label htmlFor="c-de">Bezeichnung (Deutsch)</label><input id="c-de" name="labelDe" maxLength={60} required placeholder="z. B. Betriebsferien" /></div>
      <div className="field"><label htmlFor="c-en">Bezeichnung (Englisch, optional)</label><input id="c-en" name="labelEn" maxLength={60} placeholder="e.g. Salon holidays" /></div>
      <div className="admin-form__wide admin-form__foot">
        <button type="submit" className="btn btn--solid" disabled={pending} aria-busy={pending}>{pending ? "Bitte warten …" : "Eintragen"}</button>
        {state?.error && <p className="alert" role="alert">{state.error}</p>}
        {state?.ok && !pending && <p className="admin-ok" role="status">{state.ok}</p>}
      </div>
    </form>
  );
}

export function TestMailForm() {
  const [state, action, pending] = useActionState<FormState, FormData>(sendTestMail, undefined);
  return (
    <form action={action} className="admin-testmail">
      <div className="field">
        <label htmlFor="t-to">Test-E-Mail senden an</label>
        <input id="t-to" name="to" type="email" required maxLength={120} placeholder="name@beispiel.de" autoComplete="email" />
      </div>
      <button type="submit" className="btn btn--line" disabled={pending} aria-busy={pending}>{pending ? "Wird gesendet …" : "Test senden"}</button>
      {state?.error && <p className="alert admin-testmail__msg" role="alert">{state.error}</p>}
      {state?.ok && <p className="admin-ok admin-testmail__msg" role="status">{state.ok}</p>}
    </form>
  );
}
