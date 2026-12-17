# Toast

- **Status:** implemented
- **Chunk:** 3
- **Provenance:** Local Fibra component source; files listed below.
- **License:** First-party workspace source. No standalone project-root license file was found; retain ownership and notices from this workspace.
- **Source exports:** `@/components/ui/toast`, `@/components/ui/toaster`
- **Design-system export:** `@workspace/fibra-design-system/components/ui/toast`.
- **Dependencies:** @radix-ui/react-toast, class-variance-authority, lucide-react, react
- **Usage evidence:** 1 unique consuming source file: `App.tsx`

## Source locations

- `artifacts/fibra/src/components/ui/toast.tsx:1-126`
- `artifacts/fibra/src/components/ui/toaster.tsx:1-33`

## Implementation notes

The toast primitives, toaster composition, and reducer-backed `useToast` hook are source-preserved. The story exercises standard and destructive messages, automatic dismissal, and the close affordance.
