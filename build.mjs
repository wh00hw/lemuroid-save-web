// Compila src/main.js in site/app.js e aggiorna il parametro di versione in index.html,
// così i browser non riusano uno script vecchio rimasto in cache.
import { build } from "esbuild";
import { createHash } from "node:crypto";
import { readFileSync, writeFileSync } from "node:fs";

await build({
  entryPoints: ["src/main.js"],
  bundle: true,
  minify: true,
  format: "esm",
  target: "chrome120",
  outfile: "site/app.js",
});
const hash = createHash("sha256").update(readFileSync("site/app.js")).digest("hex").slice(0, 10);
const html = readFileSync("site/lemuroid/index.html", "utf8").replace(/src="\.\.\/app\.js(\?v=[0-9a-f]+)?"/, `src="../app.js?v=${hash}"`);
writeFileSync("site/lemuroid/index.html", html);
console.log(`site/app.js pronto (v=${hash})`);
