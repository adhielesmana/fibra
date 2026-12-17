# Label

- **Status:** implemented
- **Chunk:** 1
- **Provenance:** Local Fibra component source; files listed below.
- **License:** First-party workspace source. No standalone project-root license file was found; retain ownership and notices from this workspace.
- **Source exports:** `@/components/ui/label`
- **Design-system export:** `@workspace/fibra-design-system/components/ui/label` after completion of this family.
- **Dependencies:** @radix-ui/react-label, class-variance-authority, react
- **Usage evidence:** 2 unique consuming source files: `components/ui/field.tsx`, `components/ui/form.tsx`

## Source locations

- `artifacts/fibra/src/components/ui/label.tsx:1-25`

## Build contract for the pilot

Radix Label with forwarded props/ref and peer-disabled styling. The source exports `Label`; `labelVariants` remains internal.

Port the source implementation and preserve its public behavior. The only source adaptation permitted is replacing the app alias for the shared `cn` utility with this artifact's relative utility import. Style values must resolve through the generated Fibra tokens.
