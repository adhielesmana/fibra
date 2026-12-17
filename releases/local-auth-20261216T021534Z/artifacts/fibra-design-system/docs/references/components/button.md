# Button

- **Status:** implemented
- **Chunk:** 1
- **Provenance:** Local Fibra component source; files listed below.
- **License:** First-party workspace source. No standalone project-root license file was found; retain ownership and notices from this workspace.
- **Source exports:** `@/components/ui/button`
- **Design-system export:** `@workspace/fibra-design-system/components/ui/button` after completion of this family.
- **Dependencies:** @radix-ui/react-slot, class-variance-authority, react
- **Usage evidence:** 6 unique consuming source files: `components/ui/alert-dialog.tsx`, `components/ui/calendar.tsx`, `components/ui/carousel.tsx`, `components/ui/input-group.tsx`, `components/ui/pagination.tsx`, `components/ui/sidebar.tsx`

## Source locations

- `artifacts/fibra/src/components/ui/button.tsx:1-64`

## Build contract for the pilot

Variants: default, destructive, outline, secondary, ghost, and link. Sizes: default, sm, lg, and icon. It forwards native button props and refs and supports asChild through Radix Slot.

Port the source implementation and preserve its public behavior. The only source adaptation permitted is replacing the app alias for the shared `cn` utility with this artifact's relative utility import. Style values must resolve through the generated Fibra tokens.
