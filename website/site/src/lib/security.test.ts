import { beforeAll, describe, expect, it } from "vitest";

beforeAll(() => {
  process.env.DATABASE_PATH = ":memory:";
});

describe("Admin-Sitzung", () => {
  it("akzeptiert nur gültig signierte, nicht abgelaufene Tokens", async () => {
    const { verifyToken } = await import("./auth");
    const { createHmac } = await import("node:crypto");
    const { getDb, getSecret } = await import("./db");
    const exp = Math.floor(Date.now() / 1000) + 60;
    const mac = createHmac("sha256", getSecret(getDb())).update(`admin.${exp}`).digest("hex");
    expect(verifyToken(`${exp}.${mac}`)).toBe(true);
    expect(verifyToken(`${exp + 1}.${mac}`)).toBe(false); // Ablauf manipuliert
    expect(verifyToken(`${exp}.${"0".repeat(64)}`)).toBe(false);
    expect(verifyToken(`${exp}.${mac}`, (exp + 1) * 1000)).toBe(false); // abgelaufen
    expect(verifyToken(undefined)).toBe(false);
    expect(verifyToken("kaputt")).toBe(false);
  });
  it("prüft das Passwort (Demo-Passwort nur außerhalb der Produktion)", async () => {
    const { checkPassword } = await import("./auth");
    expect(checkPassword("faden-demo")).toBe(true);
    expect(checkPassword("falsch")).toBe(false);
  });
});

describe("Rate-Limit", () => {
  it("blockiert nach dem Limit und gibt nach Ablauf wieder frei", async () => {
    const { rateLimit, sameOrigin } = await import("./rateLimit");
    const t0 = 1_000_000;
    expect([1, 2, 3].map(() => rateLimit("k", 3, 1000, t0))).toEqual([true, true, true]);
    expect(rateLimit("k", 3, 1000, t0 + 10)).toBe(false);
    expect(rateLimit("k", 3, 1000, t0 + 1001)).toBe(true);
    expect(sameOrigin(new Headers({ origin: "http://localhost:3000", host: "localhost:3000" }))).toBe(true);
    expect(sameOrigin(new Headers({ origin: "https://evil.example", host: "localhost:3000" }))).toBe(false);
    expect(sameOrigin(new Headers({ host: "localhost:3000" }))).toBe(false);
  });
});
