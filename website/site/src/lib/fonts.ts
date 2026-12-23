import localFont from "next/font/local";

// Selbst gehostet (SIL Open Font License), keine Anfragen an fremde Server
export const imbue = localFont({
  src: "../fonts/imbue-latin-standard-normal.woff2",
  weight: "100 900",
  variable: "--font-imbue",
  display: "swap",
  fallback: ["Didot", "Georgia", "serif"],
});

export const hanken = localFont({
  src: "../fonts/hanken-grotesk-latin-wght-normal.woff2",
  weight: "100 900",
  variable: "--font-hanken",
  display: "swap",
  fallback: ["system-ui", "sans-serif"],
});

export const fontVars = `${imbue.variable} ${hanken.variable}`;
