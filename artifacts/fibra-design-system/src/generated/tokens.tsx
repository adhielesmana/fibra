/* GENERATED FROM tokens.json -- DO NOT EDIT. Run scripts/build-tokens.mjs. */
// Portable design tokens (colors as hex). Web consumes the theme via
// src/index.css; mobile (Expo) and any other platform import this object so the
// whole product shares one source of truth.
export const tokens = {
  "color": {
    "light": {
      "background": "#f8fbff",
      "foreground": "#102c4a",
      "border": "#d1dfed",
      "card": "#ffffff",
      "cardForeground": "#102c4a",
      "popover": "#ffffff",
      "popoverForeground": "#102c4a",
      "primary": "#1766d5",
      "primaryForeground": "#ffffff",
      "secondary": "#edf6ff",
      "secondaryForeground": "#102c4a",
      "muted": "#f1f6fb",
      "mutedForeground": "#627b9a",
      "accent": "#dceeff",
      "accentForeground": "#104ead",
      "destructive": "#b9473e",
      "destructiveForeground": "#ffffff",
      "input": "#cbd9eb",
      "ring": "#1766d5",
      "chart1": "#1766d5",
      "chart2": "#278b9d",
      "chart3": "#102c4a",
      "chart4": "#72a7e9",
      "chart5": "#b9473e",
      "sidebar": "#102c4a",
      "sidebarForeground": "#ffffff",
      "sidebarBorder": "#16497d",
      "sidebarPrimary": "#1766d5",
      "sidebarPrimaryForeground": "#ffffff",
      "sidebarAccent": "#16497d",
      "sidebarAccentForeground": "#ffffff",
      "sidebarRing": "#7db7ff"
    },
    "dark": {
      "background": "#0a1524",
      "foreground": "#edf4ff",
      "border": "#253953",
      "card": "#102138",
      "cardForeground": "#edf4ff",
      "popover": "#102138",
      "popoverForeground": "#edf4ff",
      "primary": "#4d94f5",
      "primaryForeground": "#07172b",
      "secondary": "#1a2f4c",
      "secondaryForeground": "#edf4ff",
      "muted": "#152941",
      "mutedForeground": "#9db2cb",
      "accent": "#183c69",
      "accentForeground": "#b8d7ff",
      "destructive": "#df665e",
      "destructiveForeground": "#1e0d0b",
      "input": "#2b405c",
      "ring": "#4d94f5",
      "chart1": "#4d94f5",
      "chart2": "#62c2d2",
      "chart3": "#92b8eb",
      "chart4": "#aacbff",
      "chart5": "#df665e",
      "sidebar": "#071426",
      "sidebarForeground": "#edf4ff",
      "sidebarBorder": "#1e3654",
      "sidebarPrimary": "#4d94f5",
      "sidebarPrimaryForeground": "#071426",
      "sidebarAccent": "#152941",
      "sidebarAccentForeground": "#edf4ff",
      "sidebarRing": "#4d94f5"
    }
  },
  "fontFamily": {
    "sans": [
      "Space Grotesk",
      "sans-serif"
    ],
    "serif": [
      "Instrument Serif",
      "serif"
    ],
    "mono": [
      "DM Mono",
      "monospace"
    ]
  },
  "radius": "0.5rem",
  "spacing": "0.25rem"
} as const;

export type Tokens = typeof tokens;
export default tokens;
