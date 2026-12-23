"use client";

import { createContext, useCallback, useContext, useEffect, useRef, useState } from "react";
import type { Lang } from "@/lib/content";
import { t } from "@/lib/i18n";
import { BookingFlow } from "./BookingFlow";

export interface OpenOptions { service?: string; stylist?: string; date?: string; time?: string; note?: string }
const Ctx = createContext<((o?: OpenOptions) => void) | null>(null);
export const useBooking = () => useContext(Ctx);

const CLOSE_MS = 420;

/** Buchungs-Panel (seitlich), das überall auf der Seite geöffnet werden kann */
export function BookingProvider({ lang, children }: { lang: Lang; children: React.ReactNode }) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const opener = useRef<HTMLElement | null>(null);
  const [session, setSession] = useState<{ key: number; opts: OpenOptions } | null>(null);
  const [visible, setVisible] = useState(false);

  const open = useCallback((opts: OpenOptions = {}) => {
    opener.current = document.activeElement as HTMLElement | null;
    setSession((s) => ({ key: (s?.key ?? 0) + 1, opts }));
  }, []);

  const close = useCallback(() => {
    setVisible(false);
    document.documentElement.classList.remove("bk-open");
    window.setTimeout(() => {
      dialogRef.current?.close();
      setSession(null);
      opener.current?.focus?.();
    }, CLOSE_MS);
  }, []);

  useEffect(() => {
    const dlg = dialogRef.current;
    if (!session || !dlg) return;
    if (!dlg.open) dlg.showModal();
    document.documentElement.classList.add("bk-open");
    const id = requestAnimationFrame(() => setVisible(true));
    return () => cancelAnimationFrame(id);
  }, [session]);

  return (
    <Ctx.Provider value={open}>
      {children}
      <dialog
        ref={dialogRef}
        className={`bk${visible ? " is-open" : ""}`}
        aria-label={t(lang, "bk.title")}
        onCancel={(e) => { e.preventDefault(); close(); }}
        onClick={(e) => { if (e.target === dialogRef.current) close(); }}
      >
        <div className="bk__panel">
          {session && (
            <BookingFlow
              key={session.key} lang={lang} onClose={close}
              initialService={session.opts.service} initialStylist={session.opts.stylist}
              initialDate={session.opts.date} initialTime={session.opts.time} initialNote={session.opts.note}
            />
          )}
        </div>
      </dialog>
    </Ctx.Provider>
  );
}
