# Toggle

- **Status:** implemented
- **Chunk:** 3
- **Provenance:** Local Fibra component source; files listed below.
- **License:** First-party workspace source. No standalone project-root license file was found; retain ownership and notices from this workspace.
- **Source exports:** `@/components/ui/toggle`
- **Design-system export:** `@workspace/fibra-design-system/components/ui/toggle`.
- **Dependencies:** @radix-ui/react-toggle, class-variance-authority, react
- **Usage evidence:** 1 unique consuming source file: `components/ui/toggle-group.tsx`

## Source locations

- `artifacts/fibra/src/components/ui/toggle.tsx:1-42`

## Implementation notes

The Radix-backed pressed state, default and outline variants, and three source sizes are preserved. The story also includes a disabled state and demonstrates the ToggleGroup consumer contract.
