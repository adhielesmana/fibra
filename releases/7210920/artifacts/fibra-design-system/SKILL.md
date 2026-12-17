# Fibra Design System

This package documents the visual language and reusable component source from
the Fibra FTTH open-access marketplace. `tokens.json` is the source of truth
for the complete light and dark color roles, font families, base spacing, and
base radius. Do not hand-edit the generated theme or token modules.

## Source and retained brand

- Visual tokens come from `artifacts/fibra/src/index.css`.
- The current Fibra interface uses Space Grotesk, Instrument Serif for editorial
  emphasis, and DM Mono for compact technical metadata.
- DM Mono is loaded by the app's global CSS and is used for small metadata labels
  and network codes.
- The primary wordmark and favicon are retained in `docs/references/logos/`.
- The source-backed component inventory is in
  `docs/references/component-inventory.md`; read each family's reference file
  before implementing or changing that family.

## Design and composition guidance

- The source maps clear blue to primary actions, cyan to supporting accents, and
  pale blue to product surfaces.
- Use Space Grotesk for interface text, Instrument Serif for editorial emphasis,
  and DM Mono for compact technical metadata and tracked uppercase micro-labels.
- Build spacing from the source's 0.25rem (4px) step and derive corner
  treatments from its 0.5rem (8px) base radius.
- The default Button uses the primary role and border. The outline variant
  inherits its surrounding text color and surface.
- The light muted text and dark destructive foreground use existing Fibra
  colors adjusted to keep their text contrast at or above WCAG AA.

Fibra's source does not document a broader voice-and-tone or motion system, so
this package does not add one.

## Component catalog

All 54 source-backed component families are implemented and cataloged in
`docs/references/component-inventory.md`; each family has a reference and preview.

The original Fibra app remains unchanged unless the user separately approves
migrating it to this package.
