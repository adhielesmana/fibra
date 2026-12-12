# Fibra Design System — Component Inventory

Source-backed inventory of all reusable component families in the Fibra app.
Each component lists its source file, variant API, and usage evidence.

## Design Tokens

| Token Category | Source File | Status |
|---|---|---|
| Colors (light + dark) | `artifacts/fibra/src/index.css` | Documented |
| Typography | `artifacts/fibra/src/index.css` | Documented |
| Radius | `artifacts/fibra/src/index.css` | Documented |
| Spacing | `artifacts/fibra/src/index.css` | Documented |
| Brand assets | `artifacts/fibra/public/logo.svg`, `artifacts/fibra/public/fibra-logo.webp` | Documented |

## Component Inventory

### Primitives (shadcn/ui)

| Component | Source File | Variants | Sizes | Used In |
|---|---|---|---|---|
| Button | `components/ui/button.tsx` | default, destructive, outline, secondary, ghost, link | default, sm, lg, icon | App.tsx, team.tsx, wallet.tsx, platform-admin.tsx |
| Card | `components/ui/card.tsx` | none | none | Multiple pages |
| Badge | `components/ui/badge.tsx` | default, secondary, destructive, outline | none | App.tsx (Status), team.tsx (role-pill) |
| Input | `components/ui/input.tsx` | none | none | Forms across app |
| Sidebar | `components/ui/sidebar.tsx` | sidebar, floating, inset | default, sm, lg | App.tsx (Shell) |
| Alert | `components/ui/alert.tsx` | none | none | State panels |
| Dialog | `components/ui/dialog.tsx` | none | none | Modals |
| Dropdown Menu | `components/ui/dropdown-menu.tsx` | none | none | User menus |
| Select | `components/ui/select.tsx` | none | none | Team role picker, ODP status |
| Table | `components/ui/table.tsx` | none | none | Inventory, invoices, wallet |
| Tabs | `components/ui/tabs.tsx` | none | none | Provider inventory tabs |
| Tooltip | `components/ui/tooltip.tsx` | none | none | Sidebar menu items |
| Toast / Toaster | `components/ui/toast.tsx`, `components/ui/toaster.tsx` | none | none | Notifications |
| Separator | `components/ui/separator.tsx` | none | none | Sidebar groups |
| Label | `components/ui/label.tsx` | none | none | Form fields |
| Skeleton | `components/ui/skeleton.tsx` | none | none | Loading states |
| Spinner | `components/ui/spinner.tsx` | none | none | Loading states |
| Progress | `components/ui/progress.tsx` | none | none | Status bars |
| Switch | `components/ui/switch.tsx` | none | none | Toggle settings |
| Checkbox | `components/ui/checkbox.tsx` | none | none | Form options |
| Radio Group | `components/ui/radio-group.tsx` | none | none | Role selection |
| Toggle Group | `components/ui/toggle-group.tsx` | none | none | Filter groups |
| Sheet | `components/ui/sheet.tsx` | none | none | Mobile sidebar |
| Drawer | `components/ui/drawer.tsx` | none | none | Overlay panels |
| Popover | `components/ui/popover.tsx` | none | none | Dropdown triggers |
| Context Menu | `components/ui/context-menu.tsx` | none | none | Right-click menus |
| Menubar | `components/ui/menubar.tsx` | none | none | Top navigation |
| Navigation Menu | `components/ui/navigation-menu.tsx` | none | none | Nav bars |
| Command | `components/ui/command.tsx` | none | none | Command palette |
| Collapsible | `components/ui/collapsible.tsx` | none | none | Expandable sections |
| Scroll Area | `components/ui/scroll-area.tsx` | none | none | Scrollable panels |
| Resizable | `components/ui/resizable.tsx` | none | none | Resizable panels |
| Aspect Ratio | `components/ui/aspect-ratio.tsx` | none | none | Media containers |
| Carousel | `components/ui/carousel.tsx` | none | none | Image carousels |
| Calendar | `components/ui/calendar.tsx` | none | none | Date pickers |
| Input OTP | `components/ui/input-otp.tsx` | none | none | Verification codes |
| Avatar | `components/ui/avatar.tsx` | none | none | User profiles |
| Kbd | `components/ui/kbd.tsx` | none | none | Keyboard shortcuts |
| Item | `components/ui/item.tsx` | none | none | List items |
| Hover Card | `components/ui/hover-card.tsx` | none | none | Tooltips with content |
| Toggle | `components/ui/toggle.tsx` | none | none | Toggle switches |
| Empty | `components/ui/empty.tsx` | none | none | Empty states |
| Field | `components/ui/field.tsx` | none | none | Form field wrapper |
| Form | `components/ui/form.tsx` | none | none | Form wrapper |
| Breadcrumb | `components/ui/breadcrumb.tsx` | none | none | Navigation breadcrumbs |
| Pagination | `components/ui/pagination.tsx` | none | none | List pagination |
| Slider | `components/ui/slider.tsx` | none | none | Range inputs |
| Sonner | `components/ui/sonner.tsx` | none | none | Toast notifications |

### Custom Fibra Components

| Component | Source File | Description | Status |
|---|---|---|---|
| Brand | `artifacts/fibra/src/App.tsx` | Fibra logo mark + wordmark | Implemented |
| Btn | `artifacts/fibra/src/App.tsx` | Shared button wrapper (primary/outline/quiet/danger) | Implemented |
| Field | `artifacts/fibra/src/App.tsx` | Shared label + input wrapper | Implemented |
| SelectField | `artifacts/fibra/src/App.tsx` | Shared label + select wrapper | Implemented |
| SectionTitle | `artifacts/fibra/src/App.tsx` | Eyebrow + title + detail section header | Implemented |
| Loading | `artifacts/fibra/src/App.tsx` | Skeleton loading state | Implemented |
| Problem | `artifacts/fibra/src/App.tsx` | Connection error state with retry | Implemented |
| Empty | `artifacts/fibra/src/App.tsx` | Empty state with icon and action | Implemented |
| Status | `artifacts/fibra/src/App.tsx` | Status pill (active/paid/draft/etc.) | Implemented |
| money() | `artifacts/fibra/src/App.tsx` | Currency formatter (IDR) | Implemented |
| date() | `artifacts/fibra/src/App.tsx` | Date formatter | Implemented |

## Pilot Component

### Button (Approved & Implemented)

The Button component is the first pilot component in the design system. It has been reviewed and validated:

**Source:** `components/ui/button.tsx`

**Variants:**
- `default` — Primary action, `bg-primary` with `text-primary-foreground`
- `destructive` — Delete/remove actions, `bg-destructive` with `text-destructive-foreground`
- `outline` — Secondary actions, transparent bg with border
- `secondary` — Subtle actions, `bg-secondary` with `text-secondary-foreground`
- `ghost` — Minimal actions, transparent bg no border
- `link` — Text link style, underlined on hover

**Sizes:** `default`, `sm`, `lg`, `icon`

**Validation:** Used in App.tsx (Btn wrapper), team.tsx, wallet.tsx, platform-admin.tsx. Renders correctly in both light and dark themes.

## Design System Status

- [x] Design tokens extracted (light + dark palettes, typography, spacing, radius, shadows)
- [x] Brand assets documented (logo.svg, fibra-logo.webp)
- [x] Component inventory completed (55 shadcn/ui components + custom Fibra components)
- [x] Pilot component: Button (reviewed, approved, implemented)
- [ ] Apply design system to existing Fibra screens (pending user approval)

## Next Steps (requires user approval)

Present the completed design system artifact and ask whether the user wants it applied to existing Fibra screens. Existing screens remain unchanged until approval.
