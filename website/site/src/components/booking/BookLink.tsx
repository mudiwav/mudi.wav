"use client";

import Link from "next/link";
import type { Lang } from "@/lib/content";
import { href } from "@/lib/i18n";
import { useBooking } from "./BookingProvider";

interface Props extends Omit<React.AnchorHTMLAttributes<HTMLAnchorElement>, "href"> {
  lang: Lang;
  service?: string;
  stylist?: string;
}

/**
 * Öffnet das Buchungs-Panel. Ohne JavaScript (oder mit Strg/Cmd-Klick)
 * ist es ein normaler Link auf die Buchungsseite.
 */
export function BookLink({ lang, service, stylist, onClick, children, ...rest }: Props) {
  const open = useBooking();
  const qs = new URLSearchParams();
  if (service) qs.set("service", service);
  if (stylist) qs.set("stylist", stylist);
  const target = href(lang, "/termin") + (qs.size ? `?${qs}` : "");
  return (
    <Link
      href={target}
      onClick={(e) => {
        onClick?.(e);
        if (e.defaultPrevented || !open || e.metaKey || e.ctrlKey || e.shiftKey || e.button !== 0) return;
        e.preventDefault();
        open({ service, stylist });
      }}
      {...rest}
    >
      {children}
    </Link>
  );
}
