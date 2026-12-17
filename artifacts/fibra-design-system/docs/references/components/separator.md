# Separator

- **Status:** implemented
- **Chunk:** 1
- **Provenance:** Local Fibra component source; files listed below.
- **License:** First-party workspace source. No standalone project-root license file was found; retain ownership and notices from this workspace.
- **Source exports:** `@/components/ui/separator`
- **Design-system export:** `@workspace/fibra-design-system/components/ui/separator` after completion of this family.
- **Dependencies:** @radix-ui/react-separator, react
- **Usage evidence:** 4 unique consuming source files: `components/ui/button-group.tsx`, `components/ui/field.tsx`, `components/ui/item.tsx`, `components/ui/sidebar.tsx`

## Source locations

- `artifacts/fibra/src/components/ui/separator.tsx:1-28`

## Build contract for the pilot

Radix Separator with horizontal/vertical orientation and decorative semantics; forwards the primitive's props and ref.

Port the source implementation and preserve its public behavior. The only source adaptation permitted is replacing the app alias for the shared `cn` utility with this artifact's relative utility import. Style values must resolve through the generated Fibra tokens.
