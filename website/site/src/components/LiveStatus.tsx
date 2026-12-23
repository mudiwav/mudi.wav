"use client";

import { useEffect, useState } from "react";
import type { Lang } from "@/lib/content";
import { statusText } from "@/lib/format";
import { openStatus, type Closure } from "@/lib/schedule";
import { berlinNow } from "@/lib/time";

interface Props {
  lang: Lang;
  closures: Closure[];
  initialText: string;
  initialOpen: boolean;
  className?: string;
}

/** Öffnungsstatus, der sich jede Minute im Browser aktualisiert */
export function LiveStatus({ lang, closures, initialText, initialOpen, className }: Props) {
  const [state, setState] = useState({ text: initialText, open: initialOpen });

  useEffect(() => {
    const update = () => {
      const s = openStatus(berlinNow(), closures);
      setState({ text: statusText(lang, s), open: s.open });
    };
    update();
    const id = setInterval(update, 60_000);
    return () => clearInterval(id);
  }, [lang, closures]);

  return (
    <p className={`status ${className ?? ""}`} data-state={state.open ? "open" : "closed"} role="status">
      <span className="status-dot" aria-hidden="true" />
      <span>{state.text}</span>
    </p>
  );
}
