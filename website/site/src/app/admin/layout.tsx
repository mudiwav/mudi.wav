import type { Metadata, Viewport } from "next";
import "../globals.css";
import "./admin.css";
import { fontVars } from "@/lib/fonts";

export const metadata: Metadata = {
  title: { default: "Salon-Verwaltung · FADEN", template: "%s · FADEN Admin" },
  robots: { index: false, follow: false },
  referrer: "no-referrer",
};
export const viewport: Viewport = { themeColor: "#100f0d", colorScheme: "dark" };

export default function AdminLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="de" className={fontVars}>
      <body className="admin">{children}</body>
    </html>
  );
}
