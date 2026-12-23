// Vorschau: Schriften werden in preview/main.tsx selbst eingebunden (siehe fonts.css)
export default function localFont(opts: { variable?: string }) {
  return { variable: opts.variable ? opts.variable.slice(2) : "", className: "", style: {} };
}
