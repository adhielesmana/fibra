import { lazy, type ComponentType } from 'react';
import {
  BrandPage,
  ColorsPage,
  FontsPage,
  LayoutPage,
  OverviewPage,
} from './foundations';

function lazyPage(load: () => Promise<ComponentType>) {
  return lazy(async () => ({ default: await load() }));
}

const ButtonDemo = lazyPage(() =>
  import('./demos/button').then(({ ButtonDemo }) => ButtonDemo),
);
const InputDemo = lazyPage(() =>
  import('./demos/input').then(({ InputDemo }) => InputDemo),
);
const LabelDemo = lazyPage(() =>
  import('./demos/label').then(({ LabelDemo }) => LabelDemo),
);
const SeparatorDemo = lazyPage(() =>
  import('./demos/separator').then(({ SeparatorDemo }) => SeparatorDemo),
);
const TooltipDemo = lazyPage(() =>
  import('./demos/tooltip').then(({ TooltipDemo }) => TooltipDemo),
);
const CardDemo = lazyPage(() =>
  import('./demos/card').then(({ CardDemo }) => CardDemo),
);
const DialogDemo = lazyPage(() =>
  import('./demos/dialog').then(({ DialogDemo }) => DialogDemo),
);
const SheetDemo = lazyPage(() =>
  import('./demos/sheet').then(({ SheetDemo }) => SheetDemo),
);
const SkeletonDemo = lazyPage(() =>
  import('./demos/skeleton').then(({ SkeletonDemo }) => SkeletonDemo),
);
const TextareaDemo = lazyPage(() =>
  import('./demos/textarea').then(({ TextareaDemo }) => TextareaDemo),
);
const ToastDemo = lazyPage(() =>
  import('./demos/toast').then(({ ToastDemo }) => ToastDemo),
);
const ToggleDemo = lazyPage(() =>
  import('./demos/toggle').then(({ ToggleDemo }) => ToggleDemo),
);
const AccordionDemo = lazyPage(() =>
  import('./demos/accordion').then(({ AccordionDemo }) => AccordionDemo),
);
const AlertDemo = lazyPage(() =>
  import('./demos/alert').then(({ AlertDemo }) => AlertDemo),
);
const AlertDialogDemo = lazyPage(() =>
  import('./demos/alert-dialog').then(({ AlertDialogDemo }) => AlertDialogDemo),
);
const AspectRatioDemo = lazyPage(() =>
  import('./demos/aspect-ratio').then(({ AspectRatioDemo }) => AspectRatioDemo),
);
const AvatarDemo = lazyPage(() =>
  import('./demos/avatar').then(({ AvatarDemo }) => AvatarDemo),
);
const BadgeDemo = lazyPage(() =>
  import('./demos/badge').then(({ BadgeDemo }) => BadgeDemo),
);
const BreadcrumbDemo = lazyPage(() =>
  import('./demos/breadcrumb').then(({ BreadcrumbDemo }) => BreadcrumbDemo),
);
const ButtonGroupDemo = lazyPage(() =>
  import('./demos/button-group').then(({ ButtonGroupDemo }) => ButtonGroupDemo),
);
const CalendarDemo = lazyPage(() =>
  import('./demos/calendar').then(({ CalendarDemo }) => CalendarDemo),
);
const CarouselDemo = lazyPage(() =>
  import('./demos/carousel').then(({ CarouselDemo }) => CarouselDemo),
);
const ChartDemo = lazyPage(() =>
  import('./demos/chart').then(({ ChartDemo }) => ChartDemo),
);
const CheckboxDemo = lazyPage(() =>
  import('./demos/checkbox').then(({ CheckboxDemo }) => CheckboxDemo),
);
const CollapsibleDemo = lazyPage(() =>
  import('./demos/collapsible').then(({ CollapsibleDemo }) => CollapsibleDemo),
);
const CommandDemo = lazyPage(() =>
  import('./demos/command').then(({ CommandDemo }) => CommandDemo),
);
const ContextMenuDemo = lazyPage(() =>
  import('./demos/context-menu').then(({ ContextMenuDemo }) => ContextMenuDemo),
);
const DrawerDemo = lazyPage(() =>
  import('./demos/drawer').then(({ DrawerDemo }) => DrawerDemo),
);
const DropdownMenuDemo = lazyPage(() =>
  import('./demos/dropdown-menu').then(({ DropdownMenuDemo }) => DropdownMenuDemo),
);
const EmptyDemo = lazyPage(() =>
  import('./demos/empty').then(({ EmptyDemo }) => EmptyDemo),
);
const FieldDemo = lazyPage(() =>
  import('./demos/field').then(({ FieldDemo }) => FieldDemo),
);
const FormDemo = lazyPage(() =>
  import('./demos/form').then(({ FormDemo }) => FormDemo),
);
const HoverCardDemo = lazyPage(() =>
  import('./demos/hover-card').then(({ HoverCardDemo }) => HoverCardDemo),
);
const InputGroupDemo = lazyPage(() =>
  import('./demos/input-group').then(({ InputGroupDemo }) => InputGroupDemo),
);
const InputOtpDemo = lazyPage(() =>
  import('./demos/input-otp').then(({ InputOtpDemo }) => InputOtpDemo),
);
const ItemDemo = lazyPage(() =>
  import('./demos/item').then(({ ItemDemo }) => ItemDemo),
);
const KbdDemo = lazyPage(() =>
  import('./demos/kbd').then(({ KbdDemo }) => KbdDemo),
);
const MenubarDemo = lazyPage(() =>
  import('./demos/menubar').then(({ MenubarDemo }) => MenubarDemo),
);
const NavigationMenuDemo = lazyPage(() =>
  import('./demos/navigation-menu').then(({ NavigationMenuDemo }) => NavigationMenuDemo),
);
const PaginationDemo = lazyPage(() =>
  import('./demos/pagination').then(({ PaginationDemo }) => PaginationDemo),
);
const PopoverDemo = lazyPage(() =>
  import('./demos/popover').then(({ PopoverDemo }) => PopoverDemo),
);
const ProgressDemo = lazyPage(() =>
  import('./demos/progress').then(({ ProgressDemo }) => ProgressDemo),
);
const RadioGroupDemo = lazyPage(() =>
  import('./demos/radio-group').then(({ RadioGroupDemo }) => RadioGroupDemo),
);
const ResizableDemo = lazyPage(() =>
  import('./demos/resizable').then(({ ResizableDemo }) => ResizableDemo),
);
const ScrollAreaDemo = lazyPage(() =>
  import('./demos/scroll-area').then(({ ScrollAreaDemo }) => ScrollAreaDemo),
);
const SelectDemo = lazyPage(() =>
  import('./demos/select').then(({ SelectDemo }) => SelectDemo),
);
const SidebarDemo = lazyPage(() =>
  import('./demos/sidebar').then(({ SidebarDemo }) => SidebarDemo),
);
const SliderDemo = lazyPage(() =>
  import('./demos/slider').then(({ SliderDemo }) => SliderDemo),
);
const SonnerDemo = lazyPage(() =>
  import('./demos/sonner').then(({ SonnerDemo }) => SonnerDemo),
);
const SpinnerDemo = lazyPage(() =>
  import('./demos/spinner').then(({ SpinnerDemo }) => SpinnerDemo),
);
const SwitchDemo = lazyPage(() =>
  import('./demos/switch').then(({ SwitchDemo }) => SwitchDemo),
);
const TableDemo = lazyPage(() =>
  import('./demos/table').then(({ TableDemo }) => TableDemo),
);
const TabsDemo = lazyPage(() =>
  import('./demos/tabs').then(({ TabsDemo }) => TabsDemo),
);
const ToggleGroupDemo = lazyPage(() =>
  import('./demos/toggle-group').then(({ ToggleGroupDemo }) => ToggleGroupDemo),
);

export type PreviewEntry = {
  id: string;
  name: string;
  description: string;
  Page: ComponentType;
};

export type NavGroup = {
  name: string;
  entries: PreviewEntry[];
};

export const DESIGN_SYSTEM = {
  title: 'Fibra Design System',
  description:
    'Fibra visual foundations and source-backed components for the FTTH open-access marketplace.',
} as const;

export const OVERVIEW_ENTRY: PreviewEntry = {
  id: 'overview',
  name: 'Overview',
  description: 'Fibra visual foundations and the source-backed component catalog.',
  Page: OverviewPage,
};

export const NAV_GROUPS: NavGroup[] = [
  {
    name: 'Brand',
    entries: [
      {
        id: 'brand-logo',
        name: 'Logo',
        description: 'The retained Fibra wordmark and favicon.',
        Page: BrandPage,
      },
    ],
  },
  {
    name: 'Colors',
    entries: [
      {
        id: 'color-roles',
        name: 'Color roles',
        description: 'Core palette, semantic roles, charts, and sidebar colors.',
        Page: ColorsPage,
      },
    ],
  },
  {
    name: 'Fonts',
    entries: [
      {
        id: 'type-scale',
        name: 'Typography',
        description: 'Space Grotesk, Instrument Serif, and DM Mono.',
        Page: FontsPage,
      },
    ],
  },
  {
    name: 'Layout',
    entries: [
      {
        id: 'spacing-radius',
        name: 'Spacing and radius',
        description: 'The source spacing step and corner radius.',
        Page: LayoutPage,
      },
    ],
  },
  {
    name: 'Actions',
    entries: [
      {
        id: 'button-group',
        name: 'Button group',
        description: 'Related actions and controls with horizontal or vertical orientation.',
        Page: ButtonGroupDemo,
      },
      {
        id: 'button',
        name: 'Buttons',
        description: 'Source variants, sizes, disabled and focus states.',
        Page: ButtonDemo,
      },
      {
        id: 'toggle',
        name: 'Toggle',
        description: 'Pressed and unpressed button states with source variants.',
        Page: ToggleDemo,
      },
      {
        id: 'toggle-group',
        name: 'Toggle group',
        description: 'Single- or multi-select toggle controls with shared variants.',
        Page: ToggleGroupDemo,
      },
      {
        id: 'kbd',
        name: 'Keyboard key',
        description: 'Semantic keyboard hints for workspace shortcuts.',
        Page: KbdDemo,
      },
    ],
  },
  {
    name: 'Content & feedback',
    entries: [
      {
        id: 'badge',
        name: 'Badge',
        description: 'Compact status labels with four source variants.',
        Page: BadgeDemo,
      },
      {
        id: 'breadcrumb',
        name: 'Breadcrumb',
        description: 'Accessible hierarchical navigation and collapsed paths.',
        Page: BreadcrumbDemo,
      },
      {
        id: 'accordion',
        name: 'Accordion',
        description: 'Expandable content with single-open behavior.',
        Page: AccordionDemo,
      },
      {
        id: 'collapsible',
        name: 'Collapsible',
        description: 'Expandable detail content with controlled open state.',
        Page: CollapsibleDemo,
      },
      {
        id: 'empty',
        name: 'Empty state',
        description: 'Composed empty states with media, explanation, and action.',
        Page: EmptyDemo,
      },
      {
        id: 'alert',
        name: 'Alert',
        description: 'Default and destructive status messages.',
        Page: AlertDemo,
      },
      {
        id: 'toast',
        name: 'Toast',
        description: 'Actionable transient messages and dismissal.',
        Page: ToastDemo,
      },
      {
        id: 'sonner',
        name: 'Sonner notifications',
        description: 'Theme-aware toast notifications with success and error states.',
        Page: SonnerDemo,
      },
    ],
  },
  {
    name: 'Surfaces',
    entries: [
      {
        id: 'aspect-ratio',
        name: 'Aspect ratio',
        description: 'Responsive media frames with fixed proportions.',
        Page: AspectRatioDemo,
      },
      {
        id: 'avatar',
        name: 'Avatar',
        description: 'Workspace portraits with image and fallback states.',
        Page: AvatarDemo,
      },
      {
        id: 'card',
        name: 'Card',
        description: 'Composable Fibra surface primitives.',
        Page: CardDemo,
      },
      {
        id: 'item',
        name: 'Item',
        description: 'Composable rows with media, descriptions, and actions.',
        Page: ItemDemo,
      },
      {
        id: 'carousel',
        name: 'Carousel',
        description: 'Keyboard-operable horizontal and vertical content slides.',
        Page: CarouselDemo,
      },
      {
        id: 'skeleton',
        name: 'Skeleton',
        description: 'Loading placeholders for content layouts.',
        Page: SkeletonDemo,
      },
    ],
  },
  {
    name: 'Forms & inputs',
    entries: [
      {
        id: 'input',
        name: 'Input',
        description: 'Text-entry types and states.',
        Page: InputDemo,
      },
      {
        id: 'field',
        name: 'Field',
        description: 'Composable form labels, descriptions, separators, and errors.',
        Page: FieldDemo,
      },
      {
        id: 'form',
        name: 'Form',
        description: 'React Hook Form bindings with accessible validation messaging.',
        Page: FormDemo,
      },
      {
        id: 'hover-card',
        name: 'Hover card',
        description: 'Supplemental provider details on hover or keyboard focus.',
        Page: HoverCardDemo,
      },
      {
        id: 'input-group',
        name: 'Input group',
        description: 'Inputs with aligned prefixes, suffixes, and actions.',
        Page: InputGroupDemo,
      },
      {
        id: 'input-otp',
        name: 'Input OTP',
        description: 'Accessible segmented one-time verification codes.',
        Page: InputOtpDemo,
      },
      {
        id: 'calendar',
        name: 'Calendar',
        description: 'Selectable dates with month navigation and focus management.',
        Page: CalendarDemo,
      },
      {
        id: 'checkbox',
        name: 'Checkbox',
        description: 'Single and indeterminate selection states.',
        Page: CheckboxDemo,
      },
      {
        id: 'label',
        name: 'Label',
        description: 'Accessible labels and disabled relationships.',
        Page: LabelDemo,
      },
      {
        id: 'textarea',
        name: 'Textarea',
        description: 'Multiline text entry and states.',
        Page: TextareaDemo,
      },
      {
        id: 'radio-group',
        name: 'Radio group',
        description: 'Mutually exclusive network-plan selection.',
        Page: RadioGroupDemo,
      },
      {
        id: 'select',
        name: 'Select',
        description: 'Accessible region selection with controlled state.',
        Page: SelectDemo,
      },
      {
        id: 'slider',
        name: 'Slider',
        description: 'Keyboard-operable coverage-distance range control.',
        Page: SliderDemo,
      },
      {
        id: 'switch',
        name: 'Switch',
        description: 'A controlled on/off setting for invoice reminders.',
        Page: SwitchDemo,
      },
    ],
  },
  {
    name: 'Overlays',
    entries: [
      {
        id: 'command',
        name: 'Command',
        description: 'Searchable keyboard-first workspace action palette.',
        Page: CommandDemo,
      },
      {
        id: 'context-menu',
        name: 'Context menu',
        description: 'Right-click actions with checkbox and radio options.',
        Page: ContextMenuDemo,
      },
      {
        id: 'dialog',
        name: 'Dialog',
        description: 'Modal content with focus management.',
        Page: DialogDemo,
      },
      {
        id: 'alert-dialog',
        name: 'Alert dialog',
        description: 'Blocking confirmation with explicit actions.',
        Page: AlertDialogDemo,
      },
      {
        id: 'sheet',
        name: 'Sheet',
        description: 'Side-panel overlays with dialog behavior.',
        Page: SheetDemo,
      },
      {
        id: 'drawer',
        name: 'Drawer',
        description: 'Mobile-oriented bottom drawer with focus management.',
        Page: DrawerDemo,
      },
      {
        id: 'dropdown-menu',
        name: 'Dropdown menu',
        description: 'Action and filter menu with check and radio controls.',
        Page: DropdownMenuDemo,
      },
      {
        id: 'popover',
        name: 'Popover',
        description: 'Anchored contextual content for coverage filtering.',
        Page: PopoverDemo,
      },
      {
        id: 'menubar',
        name: 'Menubar',
        description: 'Persistent menus with keyboard navigation and selection state.',
        Page: MenubarDemo,
      },
      {
        id: 'navigation-menu',
        name: 'Navigation menu',
        description: 'Accessible site navigation with a content viewport.',
        Page: NavigationMenuDemo,
      },
      {
        id: 'tooltip',
        name: 'Tooltip',
        description: 'A portaled tooltip with a Radix trigger and provider.',
        Page: TooltipDemo,
      },
    ],
  },
  {
    name: 'Structure',
    entries: [
      {
        id: 'separator',
        name: 'Separator',
        description: 'Horizontal and vertical dividers.',
        Page: SeparatorDemo,
      },
      {
        id: 'pagination',
        name: 'Pagination',
        description: 'Accessible page navigation with current-page feedback.',
        Page: PaginationDemo,
      },
      {
        id: 'resizable',
        name: 'Resizable panels',
        description: 'Keyboard-accessible adjustable workspace panes.',
        Page: ResizableDemo,
      },
      {
        id: 'scroll-area',
        name: 'Scroll area',
        description: 'Styled scrollbars for long provider lists.',
        Page: ScrollAreaDemo,
      },
      {
        id: 'sidebar',
        name: 'Sidebar',
        description: 'Responsive workspace navigation with composable sections.',
        Page: SidebarDemo,
      },
    ],
  },
  {
    name: 'Data & charts',
    entries: [
      {
        id: 'chart',
        name: 'Chart',
        description: 'Responsive chart container, tooltip, and legend primitives.',
        Page: ChartDemo,
      },
      {
        id: 'progress',
        name: 'Progress',
        description: 'A dynamic progress indicator for installation evidence.',
        Page: ProgressDemo,
      },
      {
        id: 'spinner',
        name: 'Spinner',
        description: 'Accessible loading indicators with adjustable sizes.',
        Page: SpinnerDemo,
      },
      {
        id: 'table',
        name: 'Table',
        description: 'Semantic invoice table with responsive horizontal overflow.',
        Page: TableDemo,
      },
      {
        id: 'tabs',
        name: 'Tabs',
        description: 'Keyboard-operable panels for coverage and provider information.',
        Page: TabsDemo,
      },
    ],
  },
];

export const ALL_ENTRIES: PreviewEntry[] = [
  OVERVIEW_ENTRY,
  ...NAV_GROUPS.flatMap((group) => group.entries),
];

const duplicateIds = ALL_ENTRIES.map((entry) => entry.id).filter(
  (id, index, ids) => ids.indexOf(id) !== index,
);
if (duplicateIds.length > 0) {
  throw new Error(
    `Duplicate preview page id(s): ${[...new Set(duplicateIds)].join(', ')}`,
  );
}
