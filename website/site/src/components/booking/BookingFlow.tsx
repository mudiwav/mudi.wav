"use client";

import Link from "next/link";
import { useEffect, useId, useMemo, useRef, useState } from "react";
import { CATEGORIES, SERVICES, getService, getStylist, type Lang } from "@/lib/content";
import { skilledFor, priceFor } from "@/lib/availability";
import { longDate, shortDate } from "@/lib/format";
import { href, money, t, type DictKey } from "@/lib/i18n";
import { addDays, berlinNow, dateOf, isDayKey, isHHMM, type DayKey } from "@/lib/time";
import { validateContact, type FieldErrors } from "@/lib/validation";

type Step = 1 | 2 | 3 | 4 | 5 | "done";

interface DayData {
  date: DayKey;
  ok: boolean;
  reason?: "range" | "closed" | "off" | "full";
  label?: string | null;
  special?: string | null;
}
interface MonthData { today: DayKey; maxDate: DayKey; days: DayData[] }
interface Done { code: string; token: string | null; email: string; mailed: boolean }

export interface BookingFlowProps {
  lang: Lang;
  initialService?: string;
  initialStylist?: string;
  /** Vorauswahl aus „Nächste freie Termine“ */
  initialDate?: string;
  initialTime?: string;
  /** Vorbelegte Anmerkung, z. B. der gewählte Look */
  initialNote?: string;
  /** Im Seitenpanel: Schließen-Knopf anzeigen */
  onClose?: () => void;
}

const monthOf = (key: DayKey) => key.slice(0, 7);
const shiftMonth = (month: string, n: number) => {
  const [y, m] = month.split("-").map(Number) as [number, number];
  const d = new Date(Date.UTC(y, m - 1 + n, 1));
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}`;
};

export function BookingFlow({ lang, initialService, initialStylist, initialDate, initialTime, initialNote, onClose }: BookingFlowProps) {
  const L = (key: DictKey, vars?: Record<string, string>) => t(lang, key, vars);
  const uid = useId();

  // Startzustand aus Voreinstellungen (z. B. „+“ bei einer Leistung oder „Termin bei Lena“)
  const preService = initialService && getService(initialService) ? initialService : null;
  const preStylist = initialStylist && getStylist(initialStylist) ? initialStylist : null;
  const preCompatible = !!(preService && preStylist && skilledFor(getService(preService)!, preStylist).length);

  // Datum/Uhrzeit nur übernehmen, wenn Leistung und Person dazu passen; ob der Termin
  // noch frei ist, prüft der Server beim Absenden (sonst zurück zur Zeitauswahl).
  const preDate = preService && (!preStylist || preCompatible) && isDayKey(initialDate) ? initialDate : null;
  const preTime = preDate && isHHMM(initialTime) ? initialTime : null;

  const [step, setStep] = useState<Step>(preDate ? (preTime ? 5 : 4) : preService ? (preCompatible ? 3 : 2) : 1);
  const [serviceId, setServiceId] = useState<string | null>(preService);
  const [stylist, setStylist] = useState<string>(preStylist && (!preService || preCompatible) ? preStylist : "any");
  const [stylistLocked, setStylistLocked] = useState(!!preStylist && (!preService || preCompatible));
  const [date, setDate] = useState<DayKey | null>(preDate);
  const [time, setTime] = useState<string | null>(preTime);

  const [month, setMonth] = useState(() => monthOf(preDate ?? berlinNow().key));
  const [monthRes, setMonthRes] = useState<{ key: string; data?: MonthData; error?: boolean } | null>(null);
  const autoAdvanced = useRef(false);

  const [slotRes, setSlotRes] = useState<{ key: string; slots?: string[]; error?: boolean } | null>(null);
  const [slotNotice, setSlotNotice] = useState<string | null>(null);

  const [form, setForm] = useState({ name: "", email: "", phone: "", note: (initialNote ?? "").slice(0, 500), consent: false, website: "" });
  const [errors, setErrors] = useState<FieldErrors>({});
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [sending, setSending] = useState(false);
  const [done, setDone] = useState<Done | null>(null);
  const [reload, setReload] = useState(0);

  const headingRef = useRef<HTMLHeadingElement>(null);
  const bodyRef = useRef<HTMLDivElement>(null);
  const firstRender = useRef(true);

  const service = serviceId ? getService(serviceId) ?? null : null;
  const stylistObj = stylist !== "any" ? getStylist(stylist) ?? null : null;

  // Fokus und Scroll bei jedem Schrittwechsel auf die neue Überschrift
  useEffect(() => {
    if (firstRender.current) { firstRender.current = false; return; }
    bodyRef.current?.scrollTo({ top: 0 });
    headingRef.current?.focus({ preventScroll: true });
  }, [step]);

  /* ---------- Daten laden ---------- */
  // Jede Anfrage hat einen Schlüssel; „lädt“ heißt: Antwort für den aktuellen Schlüssel fehlt noch
  const monthKey = step === 3 && service ? `${service.id}|${stylist}|${month}|${lang}|${reload}` : null;
  const monthState = !monthKey || monthRes?.key === monthKey ? (monthRes?.error ? "error" : "idle") : "loading";
  const monthData = monthRes?.data ?? null;

  useEffect(() => {
    if (!monthKey || !service) return;
    const ctrl = new AbortController();
    const qs = new URLSearchParams({ service: service.id, stylist, month, lang });
    fetch(`/api/availability/days?${qs}`, { signal: ctrl.signal, cache: "no-store" })
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error(String(r.status)))))
      .then((data: MonthData) => {
        setMonthRes({ key: monthKey, data });
        // Ist im aktuellen Monat nichts mehr frei, automatisch einen Monat weiter
        if (!autoAdvanced.current) {
          autoAdvanced.current = true;
          if (!data.days.some((d) => d.ok) && monthOf(data.maxDate) > month) setMonth(shiftMonth(month, 1));
        }
      })
      .catch((e: unknown) => { if ((e as Error).name !== "AbortError") setMonthRes({ key: monthKey, error: true }); });
    return () => ctrl.abort();
    // eslint-disable-next-line react-hooks/exhaustive-deps -- monthKey enthält alle Abhängigkeiten
  }, [monthKey]);

  const slotKey = step === 4 && service && date ? `${service.id}|${stylist}|${date}|${lang}|${reload}` : null;
  const slotState = !slotKey || slotRes?.key === slotKey ? (slotRes?.error ? "error" : "idle") : "loading";
  const slots = slotRes?.key === slotKey ? slotRes?.slots ?? null : null;

  useEffect(() => {
    if (!slotKey || !service || !date) return;
    const ctrl = new AbortController();
    const qs = new URLSearchParams({ service: service.id, stylist, date, lang });
    fetch(`/api/availability/slots?${qs}`, { signal: ctrl.signal, cache: "no-store" })
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error(String(r.status)))))
      .then((data: { slots: string[] }) => setSlotRes({ key: slotKey, slots: data.slots }))
      .catch((e: unknown) => { if ((e as Error).name !== "AbortError") setSlotRes({ key: slotKey, error: true }); });
    return () => ctrl.abort();
    // eslint-disable-next-line react-hooks/exhaustive-deps -- slotKey enthält alle Abhängigkeiten
  }, [slotKey]);

  /* ---------- Auswahl ---------- */
  const chooseService = (id: string) => {
    const svc = getService(id)!;
    setServiceId(id);
    setDate(null);
    setTime(null);
    autoAdvanced.current = false;
    if (stylistLocked && stylist !== "any" && skilledFor(svc, stylist).length) {
      setStep(3);
    } else {
      if (stylist !== "any" && !skilledFor(svc, stylist).length) setStylist("any");
      setStep(2);
    }
  };
  const chooseStylist = (id: string) => {
    setStylist(id);
    setStylistLocked(false);
    setDate(null);
    setTime(null);
    autoAdvanced.current = false;
    setStep(3);
  };
  const chooseDate = (key: DayKey) => {
    setDate(key);
    setTime(null);
    setSlotNotice(null);
    setStep(4);
  };
  const chooseTime = (hhmm: string) => {
    setTime(hhmm);
    setSubmitError(null);
    setStep(5);
  };

  const goBack = () => {
    if (step === "done" || step === 1) return;
    if (step === 3 && stylistLocked) { setStep(1); return; }
    setStep((step - 1) as Step);
  };

  const canJumpTo = (n: number) => {
    if (step === "done") return false;
    if (n >= step) return false;
    return true;
  };

  const restart = () => {
    setStep(1);
    setServiceId(null);
    setStylist("any");
    setStylistLocked(false);
    setDate(null);
    setTime(null);
    setDone(null);
    setForm((f) => ({ ...f, note: "", consent: false }));
    setErrors({});
    setSubmitError(null);
    autoAdvanced.current = false;
  };

  /* ---------- Absenden ---------- */
  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (sending || !service || !date || !time) return;
    const errs = validateContact(form.name.trim(), form.email.trim(), form.phone.trim());
    if (!form.consent) errs.consent = "err.consent";
    setErrors(errs);
    setSubmitError(null);
    if (Object.keys(errs).length) {
      const first = Object.keys(errs)[0];
      document.getElementById(`${uid}-${first}`)?.focus();
      return;
    }
    setSending(true);
    try {
      const res = await fetch("/api/bookings", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ service: service.id, stylist, date, time, ...form, lang }),
      });
      const data = await res.json().catch(() => ({}));
      if (res.status === 201) {
        setDone(data as Done);
        setStep("done");
        // Andere Bereiche (z. B. „Nächste freie Termine“) aktualisieren sich
        window.dispatchEvent(new Event("faden:booked"));
      } else if (res.status === 409) {
        setTime(null);
        setSlotNotice(L("bk.taken"));
        setReload((n) => n + 1);
        setStep(4);
      } else if (res.status === 400 && data.fields) {
        const fields = data.fields as FieldErrors;
        setErrors(fields);
        setSubmitError(fields.slot ? L("bk.error") : null);
      } else if (res.status === 429) {
        setSubmitError(L("bk.tooMany"));
      } else {
        setSubmitError(L("bk.error"));
      }
    } catch {
      setSubmitError(L("bk.error"));
    } finally {
      setSending(false);
    }
  };

  /* ---------- Darstellung ---------- */
  const price = service ? priceFor(service) : null;
  const fromPrefix = service?.from ? `${L("services.from")} ` : "";
  const servicesForStep1 = useMemo(
    () => (stylistLocked && stylistObj ? SERVICES.filter((s) => stylistObj.skills.includes(s.cat)) : SERVICES),
    [stylistLocked, stylistObj],
  );

  const stepTitles: DictKey[] = ["bk.step1", "bk.step2", "bk.step3", "bk.step4", "bk.step5"];
  const stepNum = step === "done" ? 6 : step;

  return (
    <div className="flow" data-step={step}>
      <header className="flow__head">
        <p className="flow__kicker">{step === "done" ? "FADEN" : L("bk.stepOf", { n: String(step) })}</p>
        <h2 className="flow__title" id={`${uid}-title`}>{L("bk.title")}</h2>
        {onClose && (
          <button type="button" className="flow__close" onClick={onClose} aria-label={L("bk.close")}>×</button>
        )}
        {step !== "done" && (
          <ol className="flow__steps">
            {stepTitles.map((k, i) => {
              const n = i + 1;
              const cls = n === stepNum ? "is-current" : n < stepNum ? "is-done" : "";
              const label = <><span aria-hidden="true">{n < stepNum ? "✓" : n}</span><em className="flow__label">{L(k)}</em></>;
              return (
                <li key={k} className={cls} aria-current={n === stepNum ? "step" : undefined}>
                  {canJumpTo(n) && !(n === 2 && stylistLocked) ? (
                    <button type="button" className="flow__jump" onClick={() => setStep(n as Step)}>{label}</button>
                  ) : label}
                </li>
              );
            })}
          </ol>
        )}
      </header>

      <div className="flow__body" ref={bodyRef}>
        {step === 1 && (
          <section className="flow__step" aria-labelledby={`${uid}-h`}>
            <h3 className="flow__h" id={`${uid}-h`} ref={headingRef} tabIndex={-1}>
              {stylistLocked && stylistObj ? L("bk.forStylist", { n: stylistObj.name.split(" ")[0]! }) : L("bk.h1")}
            </h3>
            {CATEGORIES.map((cat) => {
              const list = servicesForStep1.filter((s) => s.cat === cat.id);
              if (!list.length) return null;
              return (
                <fieldset className="group" key={cat.id}>
                  <legend>{cat.name[lang]}</legend>
                  {list.map((s) => (
                    <button key={s.id} type="button" className={`opt${s.id === serviceId ? " is-sel" : ""}`} onClick={() => chooseService(s.id)} aria-pressed={s.id === serviceId}>
                      <span className="opt__main">
                        <span>{s.name[lang]}</span>
                        <small>{s.duration} {L("services.min")}</small>
                      </span>
                      <span className="opt__price">{s.from && <small>{L("services.from")} </small>}{money(lang, s.price)}</span>
                    </button>
                  ))}
                </fieldset>
              );
            })}
          </section>
        )}

        {step === 2 && service && (
          <section className="flow__step" aria-labelledby={`${uid}-h`}>
            <h3 className="flow__h" id={`${uid}-h`} ref={headingRef} tabIndex={-1}>{L("bk.h2")}</h3>
            <button type="button" className={`opt opt--person${stylist === "any" ? " is-sel" : ""}`} onClick={() => chooseStylist("any")} aria-pressed={stylist === "any"}>
              <span className="mono" aria-hidden="true">✦</span>
              <span className="opt__main"><span>{L("bk.any")}</span><small>{L("bk.anySub")}</small></span>
            </button>
            {skilledFor(service, "any").map((m) => (
              <button key={m.id} type="button" className={`opt opt--person${stylist === m.id ? " is-sel" : ""}`} onClick={() => chooseStylist(m.id)} aria-pressed={stylist === m.id}>
                <span className="mono" aria-hidden="true">{m.initials}</span>
                <span className="opt__main"><span>{m.name}</span><small>{m.role[lang]}</small></span>
              </button>
            ))}
          </section>
        )}

        {step === 3 && service && (
          <section className="flow__step" aria-labelledby={`${uid}-h`}>
            <h3 className="flow__h" id={`${uid}-h`} ref={headingRef} tabIndex={-1}>{L("bk.h3")}</h3>
            <Calendar
              lang={lang}
              month={month}
              data={monthData && monthOf(monthData.days[0]?.date ?? "") === month ? monthData : null}
              state={monthState}
              selected={date}
              onMonth={(n) => setMonth(shiftMonth(month, n))}
              onPick={chooseDate}
              onRetry={() => setReload((n) => n + 1)}
            />
          </section>
        )}

        {step === 4 && service && date && (
          <section className="flow__step" aria-labelledby={`${uid}-h`}>
            <h3 className="flow__h" id={`${uid}-h`} ref={headingRef} tabIndex={-1}>{L("bk.slotsFor", { d: shortDate(lang, date) })}</h3>
            {slotNotice && <p className="alert" role="alert" style={{ marginBottom: "1rem" }}>{slotNotice}</p>}
            <p className="muted" style={{ marginBottom: "1rem", fontSize: ".85rem" }}>{L("bk.duration", { m: String(service.duration) })}</p>
            {slotState === "loading" && <p className="muted" role="status">{L("bk.loading")}</p>}
            {slotState === "error" && <RetryBox lang={lang} onRetry={() => setReload((n) => n + 1)} />}
            {slotState === "idle" && slots && slots.length === 0 && <p className="muted">{L("bk.noSlots")}</p>}
            {slotState === "idle" && slots && slots.length > 0 && (
              <div className="slots" role="group" aria-label={L("bk.step4")}>
                {slots.map((s) => (
                  <button key={s} type="button" className={`slot${s === time ? " is-sel" : ""}`} onClick={() => chooseTime(s)} aria-pressed={s === time}>{s}</button>
                ))}
              </div>
            )}
          </section>
        )}

        {step === 5 && service && date && time && price && (
          <section className="flow__step" aria-labelledby={`${uid}-h`}>
            <h3 className="flow__h" id={`${uid}-h`} ref={headingRef} tabIndex={-1}>{L("bk.h5")}</h3>
            <dl className="summary">
              <div><dt>{L("bk.service")}</dt><dd>{service.name[lang]}</dd></div>
              <div><dt>{L("bk.stylist")}</dt><dd>{stylistObj ? stylistObj.name : L("bk.autoAssign")}</dd></div>
              <div><dt>{L("bk.when")}</dt><dd>{longDate(lang, date)}, {time}{lang === "de" ? " Uhr" : ""}</dd></div>
              <div><dt>{L("bk.price")}</dt><dd>{fromPrefix}{money(lang, price.priceCents / 100, true)}</dd></div>
              <div className="is-discount"><dt>{L("bk.discount")}</dt><dd>−{money(lang, price.discountCents / 100, true)}</dd></div>
              <div className="is-total"><dt>{L("bk.total")}</dt><dd><strong>{fromPrefix}{money(lang, price.totalCents / 100, true)}</strong></dd></div>
            </dl>
            {service.from && <p className="muted" style={{ fontSize: ".8rem", marginTop: ".6rem" }}>{L("bk.fromNote")}</p>}

            <form className="form" onSubmit={submit} noValidate>
              <Field id={`${uid}-name`} label={L("bk.name")} error={errors.name && L(errors.name)}>
                <input id={`${uid}-name`} name="name" autoComplete="name" required maxLength={80} value={form.name}
                  aria-invalid={!!errors.name} aria-describedby={errors.name ? `${uid}-name-err` : undefined}
                  onChange={(e) => setForm({ ...form, name: e.target.value })} />
              </Field>
              <Field id={`${uid}-email`} label={L("bk.email")} error={errors.email && L(errors.email)}>
                <input id={`${uid}-email`} name="email" type="email" autoComplete="email" inputMode="email" required maxLength={120} value={form.email}
                  aria-invalid={!!errors.email} aria-describedby={errors.email ? `${uid}-email-err` : undefined}
                  onChange={(e) => setForm({ ...form, email: e.target.value })} />
              </Field>
              <Field id={`${uid}-phone`} label={L("bk.phone")} error={errors.phone && L(errors.phone)}>
                <input id={`${uid}-phone`} name="phone" type="tel" autoComplete="tel" inputMode="tel" required maxLength={30} value={form.phone}
                  aria-invalid={!!errors.phone} aria-describedby={errors.phone ? `${uid}-phone-err` : undefined}
                  onChange={(e) => setForm({ ...form, phone: e.target.value })} />
              </Field>
              <Field id={`${uid}-note`} label={L("bk.note")}>
                <textarea id={`${uid}-note`} name="note" maxLength={500} placeholder={L("bk.notePh")} value={form.note}
                  onChange={(e) => setForm({ ...form, note: e.target.value })} />
              </Field>
              <div className="hp" aria-hidden="true">
                <label htmlFor={`${uid}-website`}>Website</label>
                <input id={`${uid}-website`} name="website" tabIndex={-1} autoComplete="off" value={form.website}
                  onChange={(e) => setForm({ ...form, website: e.target.value })} />
              </div>
              <div className="field">
                <label className="check" htmlFor={`${uid}-consent`}>
                  <input id={`${uid}-consent`} type="checkbox" checked={form.consent}
                    aria-invalid={!!errors.consent} aria-describedby={errors.consent ? `${uid}-consent-err` : undefined}
                    onChange={(e) => setForm({ ...form, consent: e.target.checked })} />
                  <span>
                    {L("bk.consent")}{" "}
                    <Link href={href(lang, "/datenschutz")} target="_blank">{L("bk.privacyLink")}</Link>
                  </span>
                </label>
                {errors.consent && <p className="field__err" id={`${uid}-consent-err`}>{L(errors.consent)}</p>}
              </div>
              {submitError && <p className="alert" role="alert">{submitError}</p>}
              <button type="submit" className="btn btn--solid btn--block" disabled={sending} aria-busy={sending}>
                {sending ? L("bk.sending") : L("bk.submit")}
              </button>
              <p className="muted" style={{ fontSize: ".75rem" }}>{L("bk.demo")}</p>
            </form>
          </section>
        )}

        {step === "done" && done && (
          <section className="flow__step done" aria-labelledby={`${uid}-h`}>
            <div className="done__icon" aria-hidden="true">✓</div>
            <h3 className="done__title" id={`${uid}-h`} ref={headingRef} tabIndex={-1}>{L("bk.doneTitle")}</h3>
            <p className="muted" style={{ marginTop: ".8rem" }}>{done.mailed ? L("bk.doneText", { email: done.email }) : L("bk.doneTextNoMail")}</p>
            <p style={{ marginTop: "1.4rem" }}>
              <span className="muted" style={{ fontSize: ".75rem", letterSpacing: ".2em", textTransform: "uppercase" }}>{L("bk.doneCode")}</span><br />
              <span className="done__code">{done.code}</span>
            </p>
            <div className="done__actions">
              {done.token && <Link className="btn btn--solid" href={href(lang, `/termin/${done.token}`)} onClick={onClose}>{L("bk.manage")}</Link>}
              <button type="button" className="btn btn--line" onClick={restart}>{L("bk.again")}</button>
            </div>
          </section>
        )}
      </div>

      {step !== "done" && (
        <footer className="flow__foot">
          {step !== 1 && (
            <button type="button" className="flow__back" onClick={goBack}>← {L("bk.back")}</button>
          )}
          {service && price && (
            <p className="flow__sum" aria-live="polite">
              <span className="flow__sumname">{service.name[lang]} · </span><strong>{fromPrefix}{money(lang, price.totalCents / 100, true)}</strong>
              <span className="strike">{money(lang, service.price)}</span>
            </p>
          )}
        </footer>
      )}
    </div>
  );
}

function Field({ id, label, error, children }: { id: string; label: string; error?: string | false; children: React.ReactNode }) {
  return (
    <div className="field">
      <label htmlFor={id}>{label}</label>
      {children}
      {error && <p className="field__err" id={`${id}-err`}>{error}</p>}
    </div>
  );
}

function RetryBox({ lang, onRetry }: { lang: Lang; onRetry: () => void }) {
  return (
    <div className="alert" role="alert">
      {t(lang, "bk.error")}{" "}
      <button type="button" className="link-arrow" onClick={onRetry} style={{ color: "inherit" }}>{t(lang, "bk.retry")}</button>
    </div>
  );
}

/* ---------- Kalender ---------- */
interface CalendarProps {
  lang: Lang;
  month: string;
  data: MonthData | null;
  state: "idle" | "loading" | "error";
  selected: DayKey | null;
  onMonth: (n: number) => void;
  onPick: (key: DayKey) => void;
  onRetry: () => void;
}

function Calendar({ lang, month, data, state, selected, onMonth, onPick, onRetry }: CalendarProps) {
  const first = `${month}-01`;
  const lead = (dateOf(first).getUTCDay() + 6) % 7; // Montag zuerst
  const [y, m] = month.split("-").map(Number) as [number, number];
  const count = new Date(Date.UTC(y, m, 0)).getUTCDate();
  const today = data?.today ?? berlinNow().key;
  const maxDate = data?.maxDate ?? addDays(today, 56);
  const title = new Intl.DateTimeFormat(lang === "de" ? "de-DE" : "en-GB", { month: "long", year: "numeric", timeZone: "UTC" }).format(dateOf(first));
  const reasonText = (d: DayData) =>
    d.reason === "closed" ? (d.label || t(lang, "bk.dayClosed")) : d.reason === "off" ? t(lang, "bk.dayOff") : d.reason === "full" ? t(lang, "bk.dayFull") : "";

  return (
    <div className="cal">
      <div className="cal__head">
        <button type="button" className="cal__nav" onClick={() => onMonth(-1)} disabled={month <= monthOf(today)} aria-label={t(lang, "bk.prevMonth")}>‹</button>
        <strong aria-live="polite">{title}</strong>
        <button type="button" className="cal__nav" onClick={() => onMonth(1)} disabled={month >= monthOf(maxDate)} aria-label={t(lang, "bk.nextMonth")}>›</button>
      </div>
      <div className="cal__wd" aria-hidden="true">
        {t(lang, "bk.weekdays").split(",").map((w) => <span key={w}>{w}</span>)}
      </div>
      {state === "error" ? (
        <RetryBox lang={lang} onRetry={onRetry} />
      ) : (
        <div className={`cal__days${state === "loading" || !data ? " is-loading" : ""}`} role="group" aria-label={title} aria-busy={state === "loading"}>
          {Array.from({ length: lead }, (_, i) => <span key={`p${i}`} className="day day--pad" aria-hidden="true" />)}
          {Array.from({ length: count }, (_, i) => {
            const key = `${month}-${String(i + 1).padStart(2, "0")}`;
            const d = data?.days.find((x) => x.date === key);
            const ok = !!d?.ok;
            const cls = ["day", key === today ? "is-today" : "", key === selected ? "is-sel" : "", d && !ok && d.reason !== "range" ? "is-closed" : ""].filter(Boolean).join(" ");
            const label = `${longDate(lang, key)}${d && !ok && d.reason !== "range" ? ` – ${reasonText(d)}` : ""}${d?.special ? ` – ${d.special}` : ""}`;
            return (
              <button key={key} type="button" className={cls} disabled={!ok} onClick={() => onPick(key)} aria-label={label} aria-pressed={key === selected} title={d?.special ?? (d && !ok ? reasonText(d) : undefined)}>
                {i + 1}
              </button>
            );
          })}
        </div>
      )}
      <p className="cal__legend">{state === "loading" ? t(lang, "bk.loading") : t(lang, "bk.legend")}</p>
    </div>
  );
}

