import "server-only";
import { NextResponse } from "next/server";
import { getService, isLang, type Lang } from "./content";
import { skilledFor } from "./availability";

export const json = (data: unknown, status = 200) =>
  NextResponse.json(data, { status, headers: { "Cache-Control": "no-store" } });

/** Liest Leistung, Person und Sprache aus den Suchparametern */
export function readChoice(params: URLSearchParams) {
  const service = getService(params.get("service") ?? "");
  const stylist = params.get("stylist") ?? "any";
  const lang: Lang = isLang(params.get("lang")) ? (params.get("lang") as Lang) : "de";
  if (!service) return null;
  if (stylist !== "any" && !skilledFor(service, stylist).length) return null;
  return { service, stylist, lang };
}

/** Buchungscode für Menschen: die ersten 8 Zeichen des Tokens */
export const bookingCode = (token: string) => `${token.slice(0, 4)}-${token.slice(4, 8)}`.toUpperCase();
