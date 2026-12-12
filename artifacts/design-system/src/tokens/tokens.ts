/**
 * Fibra Design System — Design Tokens (JavaScript)
 * Source: artifacts/fibra/src/index.css
 * All values are extracted from the existing Fibra app's CSS custom properties.
 */

export const fibraTokens = {
  // ── Colors (HSL values, light mode) ──
  colors: {
    background: '42 33% 96%',
    foreground: '197 33% 15%',
    border: '38 18% 86%',
    input: '38 18% 83%',
    ring: '31 95% 54%',
    card: '42 30% 99%',
    'card-foreground': '197 33% 15%',
    'card-border': '38 18% 86%',
    popover: '42 30% 99%',
    'popover-foreground': '197 33% 15%',
    'popover-border': '38 18% 86%',
    primary: '31 95% 54%',
    'primary-foreground': '197 38% 14%',
    'primary-border': '31 95% 54%',
    secondary: '189 25% 90%',
    'secondary-foreground': '197 33% 18%',
    'secondary-border': '189 25% 90%',
    muted: '40 20% 91%',
    'muted-foreground': '197 12% 45%',
    'muted-border': '40 20% 91%',
    accent: '185 40% 88%',
    'accent-foreground': '191 53% 22%',
    'accent-border': '185 40% 88%',
    destructive: '3 67% 52%',
    'destructive-foreground': '0 0% 100%',
    'destructive-border': '3 67% 52%',
    'chart-1': '31 95% 54%',
    'chart-2': '184 43% 41%',
    'chart-3': '197 35% 23%',
    'chart-4': '43 75% 65%',
    'chart-5': '3 67% 52%',
  },

  // ── Dark mode color overrides ──
  darkColors: {
    background: '197 32% 11%',
    foreground: '42 26% 93%',
    border: '197 20% 25%',
    input: '197 18% 27%',
    ring: '31 95% 58%',
    card: '197 28% 15%',
    'card-foreground': '42 26% 93%',
    'card-border': '197 20% 25%',
    popover: '197 28% 15%',
    'popover-foreground': '42 26% 93%',
    'popover-border': '197 20% 25%',
    primary: '31 95% 58%',
    'primary-foreground': '197 38% 8%',
    secondary: '190 22% 24%',
    'secondary-foreground': '42 26% 93%',
    muted: '197 23% 20%',
    'muted-foreground': '197 10% 65%',
    accent: '186 33% 24%',
    'accent-foreground': '183 54% 82%',
    destructive: '3 62% 58%',
    'destructive-foreground': '0 0% 100%',
    'chart-1': '31 95% 58%',
    'chart-2': '184 43% 56%',
    'chart-3': '197 35% 68%',
    'chart-4': '43 75% 70%',
    'chart-5': '3 67% 62%',
  },

  // ── Brand colors ──
  brand: {
    // Fibra brand mark colors (from index.css .brand-mark)
    orange: '#e99b3c',
    teal: '#71c7bb',
    dark: '#193940',
    light: '#f5f1e7',
  },

  // ── Typography ──
  fonts: {
    sans: "'Manrope', sans-serif",
    serif: 'Georgia, serif',
    mono: "'DM Mono', monospace",
  },

  // ── Radius ──
  radius: {
    sm: 'calc(var(--radius) - 4px)',
    md: 'calc(var(--radius) - 2px)',
    lg: 'var(--radius)',
    xl: 'calc(var(--radius) + 4px)',
    base: '0.5rem', // 8px
  },

  // ── Spacing ──
  spacing: {
    base: '0.25rem',
  },

  // ── Shadows ──
  shadows: {
    '2xs': '0px 2px 0px 0px hsl(202.8169 89.1213% 53.1373% / 0)',
    xs: '0px 2px 0px 0px hsl(202.8169 89.1213% 53.1373% / 0)',
    sm:
      '0px 2px 0px 0px hsl(202.8169 89.1213% 53.1373% / 0), 0px 1px 2px -1px hsl(202.8169 89.1213% 53.1373% / 0)',
    base:
      '0px 2px 0px 0px hsl(202.8169 89.1213% 53.1373% / 0), 0px 1px 2px -1px hsl(202.8169 89.1213% 53.1373% / 0)',
    md:
      '0px 2px 0px 0px hsl(202.8169 89.1213% 53.1373% / 0), 0px 2px 4px -1px hsl(202.8169 89.1213% 53.1373% / 0)',
    lg:
      '0px 2px 0px 0px hsl(202.8169 89.1213% 53.1373% / 0), 0px 4px 6px -1px hsl(202.8169 89.1213% 53.1373% / 0)',
    xl:
      '0px 2px 0px 0px hsl(202.8169 89.1213% 53.1373% / 0), 0px 8px 10px -1px hsl(202.8169 89.1213% 53.1373% / 0)',
    '2xl': '0px 2px 0px 0px hsl(202.8169 89.1213% 53.1373% / 0)',
  },

  // ── Border intensity for opaque buttons ──
  opaqueButtonBorderIntensity: {
    light: -8,
    dark: 9,
  },

  // ── Elevation backgrounds ──
  elevate: {
    light: {
      1: 'rgba(0, 0, 0, 0.03)',
      2: 'rgba(0, 0, 0, 0.08)',
    },
    dark: {
      1: 'rgba(255, 255, 255, 0.04)',
      2: 'rgba(255, 255, 255, 0.09)',
    },
  },
} as const;

export type FibraTokens = typeof fibraTokens;
