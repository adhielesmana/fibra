/* Build script: reads tokens.json and writes tokens.tsx.
 * Run via: npx tsx scripts/build-tokens.mjs
 * Or: pnpm --filter @workspace/fibra run build-tokens
 */
import { writeFile } from "node:fs/promises";
import path from "node:path";

const tokens = {
  "color": {
    "light": {
      "background": "#f8f6f1",
      "foreground": "#1a2c33",
      "border": "#e2ddd5",
      "card": "#fdfdfc",
      "cardForeground": "#1a2c33",
      "popover": "#fdfdfc",
      "popoverForeground": "#1a2c33",
      "primary": "#f98d1a",
      "primaryForeground": "#162a31",
      "secondary": "#dfeaec",
      "secondaryForeground": "#1f343d",
      "muted": "#edeae3",
      "mutedForeground": "#526567",
      "accent": "#d4ebed",
      "accentForeground": "#1a4b56",
      "destructive": "#d73b33",
      "destructiveForeground": "#ffffff",
      "input": "#dbd6cc",
      "ring": "#f98d1a",
      "chart1": "#f98d1a",
      "chart2": "#3c9096",
      "chart3": "#26444f",
      "chart4": "#e9c363",
      "chart5": "#d73b33",
      "sidebar": "#1c323b",
      "sidebarForeground": "#f4f2eb",
      "sidebarBorder": "#2e4752",
      "sidebarPrimary": "#fa972e",
      "sidebarPrimaryForeground": "#162a31",
      "sidebarAccent": "#2c454e",
      "sidebarAccentForeground": "#f8f6f2",
      "sidebarRing": "#fa972e"
    },
    "dark": {
      "background": "#132025",
      "foreground": "#f2efe9",
      "border": "#33454c",
      "card": "#1c2b31",
      "cardForeground": "#f2efe9",
      "popover": "#1c2b31",
      "popoverForeground": "#f2efe9",
      "primary": "#fa972e",
      "primaryForeground": "#0d181c",
      "secondary": "#30464b",
      "secondaryForeground": "#f2efe9",
      "muted": "#27383f",
      "mutedForeground": "#9daaaf",
      "accent": "#294d51",
      "accentForeground": "#b8e7ea",
      "destructive": "#d65851",
      "destructiveForeground": "#0d181c",
      "input": "#384a51",
      "ring": "#fa972e",
      "chart1": "#fa972e",
      "chart2": "#5fb9bf",
      "chart3": "#91baca",
      "chart4": "#eccb79",
      "chart5": "#df645d",
      "sidebar": "#0d181c",
      "sidebarForeground": "#f2efe9",
      "sidebarBorder": "#233339",
      "sidebarPrimary": "#fa972e",
      "sidebarPrimaryForeground": "#0d181c",
      "sidebarAccent": "#213036",
      "sidebarAccentForeground": "#f2efe9",
      "sidebarRing": "#fa972e"
    }
  },
  "fontFamily": {
    "sans": ["Inter", "sans-serif"],
    "serif": ["Georgia", "serif"],
    "mono": ["DM Mono", "monospace"]
  },
  "radius": "0.5rem",
  "spacing": "0.25rem"
} as const;

const tsContent = [
  "// PORTABLE DESIGN TOKENS (colors as hex). Web consumes the theme via",
  "// src/index.css; mobile (Expo) and any other platform import this object so the",
  "// whole product shares one source of truth.",
  "",
  "export const tokens =",
  JSON.stringify(tokens, null, 2).replace(/^"/g, "").replace(/"$/gm, "").replace(/\\n/g, "\\n") + ";",
  "",
  "export type Tokens = typeof tokens;",
  "",
  "export default tokens;",
].join("\n");

const outPath = path.resolve(new URL(import.meta.url, "./tokens.tsx").pathname);
await writeFile(outPath, tsContent, "utf-8");
console.log(`✅ Design tokens written to ${outPath}`);