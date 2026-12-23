/**
 * Admin-Anmeldung: ein Passwort aus der Umgebungsvariable ADMIN_PASSWORD,
 * Sitzung als HMAC-signiertes, httpOnly-Cookie. Das Signatur-Geheimnis liegt in der Datenbank.
 */
import "server-only";
import { createHash, createHmac, timingSafeEqual } from "node:crypto";
import { cookies } from "next/headers";
import { getDb, getSecret } from "./db";

export const COOKIE = "faden_admin";
const MAX_AGE = 8 * 60 * 60; // 8 Stunden

/** Im Entwicklungsmodus gibt es ein Demo-Passwort, in Produktion ist ADMIN_PASSWORD Pflicht */
export function adminPassword(): string | null {
  const pw = process.env.ADMIN_PASSWORD;
  if (pw && pw.length >= 8) return pw;
  return process.env.NODE_ENV === "production" ? null : "faden-demo";
}

const sha = (s: string) => createHash("sha256").update(s).digest();

export function checkPassword(input: string): boolean {
  const pw = adminPassword();
  if (!pw) return false;
  return timingSafeEqual(sha(input), sha(pw));
}

function sign(exp: number) {
  return createHmac("sha256", getSecret(getDb())).update(`admin.${exp}`).digest("hex");
}

export function verifyToken(value: string | undefined, now = Date.now()): boolean {
  if (!value) return false;
  const [expRaw, mac] = value.split(".");
  const exp = Number(expRaw);
  if (!Number.isFinite(exp) || !mac || exp * 1000 < now) return false;
  const expected = Buffer.from(sign(exp));
  const given = Buffer.from(mac);
  return expected.length === given.length && timingSafeEqual(expected, given);
}

export async function isAdmin(): Promise<boolean> {
  return verifyToken((await cookies()).get(COOKIE)?.value);
}

export async function startSession() {
  const exp = Math.floor(Date.now() / 1000) + MAX_AGE;
  (await cookies()).set(COOKIE, `${exp}.${sign(exp)}`, {
    httpOnly: true,
    sameSite: "strict",
    secure: (process.env.SITE_URL ?? "").startsWith("https://"),
    path: "/admin",
    maxAge: MAX_AGE,
  });
}

export async function endSession() {
  (await cookies()).delete({ name: COOKIE, path: "/admin" });
}
