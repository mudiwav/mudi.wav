import { notFound } from "next/navigation";

/** Alle unbekannten Adressen innerhalb einer Sprache → 404 im Seitenlayout */
export default function CatchAll() {
  notFound();
}
