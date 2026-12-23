import { isAdmin } from "@/lib/auth";
import { getDb, getMail } from "@/lib/db";

/** Vorschau einer gespeicherten HTML-Mail (nur für angemeldete Admins) */
export async function GET(_req: Request, ctx: { params: Promise<{ id: string }> }) {
  if (!(await isAdmin())) return new Response("Nicht angemeldet", { status: 401 });
  const id = Number((await ctx.params).id);
  const mail = Number.isInteger(id) ? getMail(getDb(), id) : null;
  if (!mail?.html) return new Response("Nicht gefunden", { status: 404 });
  return new Response(mail.html, {
    headers: {
      "Content-Type": "text/html; charset=utf-8",
      "Cache-Control": "no-store",
      // Mail-Inhalt isoliert anzeigen: keine Skripte, kein Nachladen
      "Content-Security-Policy": "sandbox; default-src 'none'; style-src 'unsafe-inline'; img-src data:",
    },
  });
}
