import { describe, expect, it } from "vitest";
import { BOOKING_RULES, CONTACT, getService } from "./content";
import { faqs } from "./faq";
import { money, t } from "./i18n";

describe("Häufige Fragen", () => {
  it("haben in beiden Sprachen dieselben Fragen, jede nur einmal", () => {
    const de = faqs("de").map((f) => f.id);
    expect(new Set(de).size).toBe(de.length);
    expect(faqs("en").map((f) => f.id)).toEqual(de);
  });

  it("nennen die echten Buchungsregeln und Preise", () => {
    for (const lang of ["de", "en"] as const) {
      const all = faqs(lang).map((f) => `${f.q} ${f.a}`).join(" ");
      expect(all).toContain(`${BOOKING_RULES.onlineDiscount * 100}\u00a0%`);
      expect(all).toContain(`${BOOKING_RULES.cancelHours}`);
      expect(all).toContain(`${BOOKING_RULES.maxDaysAhead / 7}`);
      expect(all).toContain(CONTACT.phone);
      expect(all).toContain(money(lang, getService("kinder")!.price));
      // Beschriftungen genau wie im Buchungsfenster
      expect(all).toContain(t(lang, "bk.any"));
      expect(all).toContain(t(lang, "bk.manage"));
    }
  });
});
