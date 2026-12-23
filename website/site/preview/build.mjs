/**
 * Baut die Vorschau als eine einzige HTML-Datei (ohne Server):
 *   node preview/build.mjs   →  preview/dist/index.html
 */
import { build } from "esbuild";
import { readFileSync, mkdirSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const dir = path.dirname(fileURLToPath(import.meta.url));
const shim = (f) => path.join(dir, "shims", f);

// Server-Module durch Browser-Fassungen ersetzen
const swap = {
  name: "preview-shims",
  setup(b) {
    b.onResolve({ filter: /^(\.\/|@\/lib\/)(db|mail|mailer)$/ }, (a) => ({ path: shim(a.path.split("/").pop() + ".ts") }));
  },
};

const out = await build({
  entryPoints: [path.join(dir, "main.tsx")],
  bundle: true,
  write: false,
  outdir: path.join(dir, "dist"),
  format: "iife",
  target: "es2022",
  minify: true,
  jsx: "automatic",
  legalComments: "none",
  loader: { ".woff2": "dataurl" },
  define: { "process.env.NODE_ENV": '"production"' },
  banner: { js: "var process={env:{}};" },
  alias: {
    "server-only": shim("server-only.ts"),
    "next/server": shim("next-server.ts"),
    "next/navigation": shim("next-navigation.ts"),
    "next/link": shim("next-link.tsx"),
    "next/font/local": shim("next-font-local.ts"),
  },
  tsconfig: path.join(dir, "..", "tsconfig.json"),
  plugins: [swap],
  logLevel: "warning",
});

const js = out.outputFiles.find((f) => f.path.endsWith(".js")).text.replaceAll("</script", "<\\/script");
const css = out.outputFiles.find((f) => f.path.endsWith(".css"))?.text ?? "";
const html = readFileSync(path.join(dir, "index.template.html"), "utf8")
  .replace("/*CSS*/", () => css)
  .replace("/*JS*/", () => js);
mkdirSync(path.join(dir, "dist"), { recursive: true });
writeFileSync(path.join(dir, "dist", "index.html"), html);
console.log(`preview/dist/index.html: ${(html.length / 1024).toFixed(0)} KB`);
