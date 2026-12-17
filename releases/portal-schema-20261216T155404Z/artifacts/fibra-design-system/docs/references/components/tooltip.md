# Tooltip

- **Status:** implemented
- **Chunk:** 1
- **Provenance:** Local Fibra component source; files listed below.
- **License:** First-party workspace source. No standalone project-root license file was found; retain ownership and notices from this workspace.
- **Source exports:** `@/components/ui/tooltip`
- **Design-system export:** `@workspace/fibra-design-system/components/ui/tooltip` after completion of this family.
- **Dependencies:** @radix-ui/react-tooltip, react
- **Usage evidence:** 2 unique consuming source files: `App.tsx`, `components/ui/sidebar.tsx`

## Source locations

- `artifacts/fibra/src/components/ui/tooltip.tsx:1-31`

## Build contract for the pilot

Radix Provider, Root, Trigger, and a portaled Content wrapper. Content defaults sideOffset to 4 and forwards the primitive's props/ref.

Port the source implementation and preserve its public behavior. The only source adaptation permitted is replacing the app alias for the shared `cn` utility with this artifact's relative utility import. Style values must resolve through the generated Fibra tokens.
