// Copies each font's license beside the fonts, as the license asks.
import { copyFileSync, mkdirSync, readdirSync } from "node:fs";

const FONTS = "node_modules/@fontsource";
mkdirSync("dist/licenses", { recursive: true });
for (const name of readdirSync(FONTS)) {
  copyFileSync(`${FONTS}/${name}/LICENSE`, `dist/licenses/${name}.txt`);
}
