# Fibra Design System

## Overview

A separate, source-backed design-system artifact extracted from the current Fibra app. Future screens can reuse its real brand tokens, logo, and component patterns without changing the existing product screens.

**Status:** Design system presented. Existing Fibra screens remain unchanged. Awaiting user approval to apply.

---

## 1. Visual Language

### Light Palette

| Token | HSL | Usage |
|---|---|---|
| background | 42 33% 96% | Page backgrounds |
| foreground | 197 33% 15% | Primary text |
| border | 38 18% 86% | Borders, dividers |
| card | 42 30% 99% | Card surfaces |
| primary | 31 95% 54% | Primary actions, brand accent |
| secondary | 189 25% 90% | Secondary surfaces |
| muted | 40 20% 91% | Muted backgrounds |
| accent | 185 40% 88% | Accent highlights |
| destructive | 3 67% 52% | Error/danger actions |

### Dark Palette

| Token | HSL | Usage |
|---|---|---|
| background | 197 32% 11% | Page backgrounds |
| foreground | 42 26% 93% | Primary text |
| border | 197 20% 25% | Borders, dividers |
| card | 197 28% 15% | Card surfaces |
| primary | 31 95% 58% | Primary actions, brand accent |
| secondary | 190 22% 24% | Secondary surfaces |
| muted | 197 23% 20% | Muted backgrounds |
| accent | 186 33% 24% | Accent highlights |
| destructive | 3 62% 58% | Error/danger actions |

### Brand Colors

| Name | Hex | Usage |
|---|---|---|
| Brand Orange | `#e99b3c` | Brand mark, primary actions |
| Brand Teal | `#71c7bb` | Brand mark, secondary accents |
| Brand Dark | `#193940` | Brand wordmark (light mode) |
| Brand Light | `#f5f1e7` | Brand wordmark (dark mode) |

### Typography

| Family | Source | Usage |
|---|---|---|
| Sans | `Manrope` (400, 500, 600, 700, 800) | UI text, headings |
| Serif | `Georgia` | Display text |
| Mono | `DM Mono` (400, 500) | Code, data, technical labels |

### Radius

| Token | Value |
|---|---|
| sm | `calc(var(--radius) - 4px)` |
| md | `calc(var(--radius) - 2px)` |
| lg | `var(--radius)` (8px) |
| xl | `calc(var(--radius) + 4px)` |

---

## 2. Component Inventory

55 shadcn/ui components + custom Fibra components documented in [`COMPONENT_INVENTORY.md`](./COMPONENT_INVENTORY.md).

**Pilot component (approved & implemented):** Button

- Source: `components/ui/button.tsx`
- Variants: default, destructive, outline, secondary, ghost, link
- Sizes: default, sm, lg, icon
- Validated in: App.tsx, team.tsx, wallet.tsx, platform-admin.tsx
- Renders correctly in both light and dark themes

---

## 3. Brand Assets

| Asset | Path | Usage |
|---|---|---|
| Logo (SVG) | `artifacts/fibra/public/logo.svg` | Wordmark + brand mark |
| Logo (WebP) | `artifacts/fibra/public/fibra-logo.webp` | Hero/landing illustrations |

The brand mark consists of four geometric "i" shapes (two orange `#e99b3c`, two teal `#71c7bb`) rotated -12deg, paired with the "fibra" wordmark in Brand Dark / Brand Light.

---

## 4. Design Tokens (Source)

All tokens are extracted from [`artifacts/fibra/src/index.css`](../../fibra/src/index.css) and available as:

- CSS: `artifacts/design-system/src/tokens/index.css`
- JavaScript: `artifacts/design-system/src/tokens/tokens.ts`

---

## 5. Status

| Milestone | Status |
|---|---|
| Extract visual language (colors, typography, radius, spacing, logo) | Complete |
| Component inventory (source evidence documented) | Complete |
| Pilot component: Button (built + validated) | Complete |
| Present finished system | Complete |
| Apply to existing Fibra screens | **Pending user approval** |

---

## 6. Next Step

Existing Fibra screens remain unchanged. The design system is presented for review. To apply the design system to existing screens, confirm approval and the system will be integrated into `artifacts/fibra/` without changing product behavior, APIs, or branding.
