// Copies each font's license beside the fonts, as the license asks.
import { copyFileSync, readdirSync } from "node:fs";

const FONTS = "node_modules/@fontsource";
for (const name of readdirSync(FONTS)) {
  copyFileSync(`${FONTS}/${name}/LICENSE`, `dist/fonts/${name}-license.txt`);
}
