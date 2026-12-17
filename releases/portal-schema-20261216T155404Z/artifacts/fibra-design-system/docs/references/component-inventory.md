# Fibra component inventory

Source: the existing Fibra workspace's `src/components/ui/` library. The source has 55 TSX modules, grouped into 54 reusable families (Toast and Toaster share one family). The user approved the five-family pilot and continued the catalog; all fifty-four families are now implemented.

**Runtime contract:** React 19; Tailwind CSS v4 utility classes; theme roles are provided by generated CSS variables in `src/index.css`; light is `:root` and dark is `.dark`. Components use Radix UI primitives where the source does, `class-variance-authority`, and the source's `cn` utility. Tooltip stories must mount `TooltipProvider`.

**Provenance and license:** Local first-party app source at `artifacts/fibra/src/components/ui/`. No project-root `LICENSE` file was found during extraction. Preserve the source workspace's ownership and notices; no upstream third-party implementation was copied beyond the source's existing npm dependencies.

## Ranked family index

| Rank | Family | Reference | Dependencies | Usage evidence | Chunk | Status |
|---:|---|---|---|---|---:|---|
| 1 | Button | [components/button.md](components/button.md) | @radix-ui/react-slot, class-variance-authority, react | 6 consumer files | 1 | implemented |
| 2 | Separator | [components/separator.md](components/separator.md) | @radix-ui/react-separator, react | 4 consumer files | 1 | implemented |
| 3 | Input | [components/input.md](components/input.md) | react | 2 consumer files | 1 | implemented |
| 4 | Label | [components/label.md](components/label.md) | @radix-ui/react-label, class-variance-authority, react | 2 consumer files | 1 | implemented |
| 5 | Tooltip | [components/tooltip.md](components/tooltip.md) | @radix-ui/react-tooltip, react | 2 consumer files | 1 | implemented |
| 6 | Card | [components/card.md](components/card.md) | react | 1 consumer file | 2 | implemented |
| 7 | Dialog | [components/dialog.md](components/dialog.md) | @radix-ui/react-dialog, lucide-react, react | 1 consumer file | 2 | implemented |
| 8 | Sheet | [components/sheet.md](components/sheet.md) | @radix-ui/react-dialog, class-variance-authority, lucide-react, react | 1 consumer file | 2 | implemented |
| 9 | Skeleton | [components/skeleton.md](components/skeleton.md) | none | 1 consumer file | 2 | implemented |
| 10 | Textarea | [components/textarea.md](components/textarea.md) | react | 1 consumer file | 2 | implemented |
| 11 | Toast | [components/toast.md](components/toast.md) | @radix-ui/react-toast, class-variance-authority, lucide-react, react | 1 consumer file | 3 | implemented |
| 12 | Toggle | [components/toggle.md](components/toggle.md) | @radix-ui/react-toggle, class-variance-authority, react | 1 consumer file | 3 | implemented |
| 13 | Accordion | [components/accordion.md](components/accordion.md) | @radix-ui/react-accordion, lucide-react, react | 0 consumer files | 3 | implemented |
| 14 | Alert | [components/alert.md](components/alert.md) | class-variance-authority, react | 0 consumer files | 3 | implemented |
| 15 | Alert Dialog | [components/alert-dialog.md](components/alert-dialog.md) | button, @radix-ui/react-alert-dialog, react | 0 consumer files | 3 | implemented |
| 16 | Aspect Ratio | [components/aspect-ratio.md](components/aspect-ratio.md) | @radix-ui/react-aspect-ratio | 0 consumer files | 4 | implemented |
| 17 | Avatar | [components/avatar.md](components/avatar.md) | @radix-ui/react-avatar, react | 0 consumer files | 4 | implemented |
| 18 | Badge | [components/badge.md](components/badge.md) | class-variance-authority, react | 0 consumer files | 4 | implemented |
| 19 | Breadcrumb | [components/breadcrumb.md](components/breadcrumb.md) | @radix-ui/react-slot, lucide-react, react | 0 consumer files | 4 | implemented |
| 20 | Button Group | [components/button-group.md](components/button-group.md) | separator, @radix-ui/react-slot, class-variance-authority | 0 consumer files | 4 | implemented |
| 21 | Calendar | [components/calendar.md](components/calendar.md) | button, lucide-react, react, react-day-picker | 0 consumer files | 5 | implemented |
| 22 | Carousel | [components/carousel.md](components/carousel.md) | button, embla-carousel-react, lucide-react, react | 0 consumer files | 5 | implemented |
| 23 | Chart | [components/chart.md](components/chart.md) | react, recharts | 0 consumer files | 5 | implemented |
| 24 | Checkbox | [components/checkbox.md](components/checkbox.md) | @radix-ui/react-checkbox, lucide-react, react | 0 consumer files | 5 | implemented |
| 25 | Collapsible | [components/collapsible.md](components/collapsible.md) | @radix-ui/react-collapsible | 0 consumer files | 5 | implemented |
| 26 | Command | [components/command.md](components/command.md) | dialog, @radix-ui/react-dialog, cmdk, lucide-react, react | 0 consumer files | 6 | implemented |
| 27 | Context Menu | [components/context-menu.md](components/context-menu.md) | @radix-ui/react-context-menu, lucide-react, react | 0 consumer files | 6 | implemented |
| 28 | Drawer | [components/drawer.md](components/drawer.md) | react, vaul | 0 consumer files | 6 | implemented |
| 29 | Dropdown Menu | [components/dropdown-menu.md](components/dropdown-menu.md) | @radix-ui/react-dropdown-menu, lucide-react, react | 0 consumer files | 6 | implemented |
| 30 | Empty | [components/empty.md](components/empty.md) | class-variance-authority | 0 consumer files | 6 | implemented |
| 31 | Field | [components/field.md](components/field.md) | label, separator, class-variance-authority, react | 0 consumer files | 7 | implemented |
| 32 | Form | [components/form.md](components/form.md) | label, @radix-ui/react-label, @radix-ui/react-slot, react, react-hook-form | 0 consumer files | 7 | implemented |
| 33 | Hover Card | [components/hover-card.md](components/hover-card.md) | @radix-ui/react-hover-card, react | 0 consumer files | 7 | implemented |
| 34 | Input Group | [components/input-group.md](components/input-group.md) | button, input, textarea, class-variance-authority, react | 0 consumer files | 7 | implemented |
| 35 | Input Otp | [components/input-otp.md](components/input-otp.md) | input-otp, lucide-react, react | 0 consumer files | 7 | implemented |
| 36 | Item | [components/item.md](components/item.md) | separator, @radix-ui/react-slot, class-variance-authority, react | 0 consumer files | 8 | implemented |
| 37 | Kbd | [components/kbd.md](components/kbd.md) | none | 0 consumer files | 8 | implemented |
| 38 | Menubar | [components/menubar.md](components/menubar.md) | @radix-ui/react-menubar, lucide-react, react | 0 consumer files | 8 | implemented |
| 39 | Navigation Menu | [components/navigation-menu.md](components/navigation-menu.md) | @radix-ui/react-navigation-menu, class-variance-authority, lucide-react, react | 0 consumer files | 8 | implemented |
| 40 | Pagination | [components/pagination.md](components/pagination.md) | button, lucide-react, react | 0 consumer files | 8 | implemented |
| 41 | Popover | [components/popover.md](components/popover.md) | @radix-ui/react-popover, react | 0 consumer files | 9 | implemented |
| 42 | Progress | [components/progress.md](components/progress.md) | @radix-ui/react-progress, react | 0 consumer files | 9 | implemented |
| 43 | Radio Group | [components/radio-group.md](components/radio-group.md) | @radix-ui/react-radio-group, lucide-react, react | 0 consumer files | 9 | implemented |
| 44 | Resizable | [components/resizable.md](components/resizable.md) | lucide-react, react-resizable-panels | 0 consumer files | 9 | implemented |
| 45 | Scroll Area | [components/scroll-area.md](components/scroll-area.md) | @radix-ui/react-scroll-area, react | 0 consumer files | 9 | implemented |
| 46 | Select | [components/select.md](components/select.md) | @radix-ui/react-select, lucide-react, react | 0 consumer files | 10 | implemented |
| 47 | Sidebar | [components/sidebar.md](components/sidebar.md) | button, input, separator, sheet, skeleton, tooltip, @radix-ui/react-slot, class-variance-authority, lucide-react, react | 0 consumer files | 10 | implemented |
| 48 | Slider | [components/slider.md](components/slider.md) | @radix-ui/react-slider, react | 0 consumer files | 10 | implemented |
| 49 | Sonner | [components/sonner.md](components/sonner.md) | next-themes, sonner | 0 consumer files | 10 | implemented |
| 50 | Spinner | [components/spinner.md](components/spinner.md) | lucide-react | 0 consumer files | 10 | implemented |
| 51 | Switch | [components/switch.md](components/switch.md) | @radix-ui/react-switch, react | 0 consumer files | 11 | implemented |
| 52 | Table | [components/table.md](components/table.md) | react | 0 consumer files | 11 | implemented |
| 53 | Tabs | [components/tabs.md](components/tabs.md) | @radix-ui/react-tabs, react | 0 consumer files | 11 | implemented |
| 54 | Toggle Group | [components/toggle-group.md](components/toggle-group.md) | toggle, @radix-ui/react-toggle-group, class-variance-authority, react | 0 consumer files | 11 | implemented |
