# Input

- **Status:** implemented
- **Chunk:** 1
- **Provenance:** Local Fibra component source; files listed below.
- **License:** First-party workspace source. No standalone project-root license file was found; retain ownership and notices from this workspace.
- **Source exports:** `@/components/ui/input`
- **Design-system export:** `@workspace/fibra-design-system/components/ui/input` after completion of this family.
- **Dependencies:** react
- **Usage evidence:** 2 unique consuming source files: `components/ui/input-group.tsx`, `components/ui/sidebar.tsx`

## Source locations

- `artifacts/fibra/src/components/ui/input.tsx:1-21`

## Build contract for the pilot

Native input props and ref are forwarded. Includes source styling for file inputs, placeholders, focus, read-only, disabled, and invalid states.

Port the source implementation and preserve its public behavior. The only source adaptation permitted is replacing the app alias for the shared `cn` utility with this artifact's relative utility import. Style values must resolve through the generated Fibra tokens.
