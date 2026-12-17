import { Info } from 'lucide-react';
import { Button } from '../components/ui/button';
import { Input } from '../components/ui/input';
import { Label } from '../components/ui/label';
import { Separator } from '../components/ui/separator';
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from '../components/ui/tooltip';
import { Guidelines } from './parts';

const CORE_SWATCHES = [
  { name: 'primary', label: 'Primary' },
  { name: 'secondary', label: 'Secondary' },
  { name: 'accent', label: 'Accent' },
] as const;

const COLOR_GROUPS = [
  {
    title: 'Core palette',
    roles: ['primary', 'secondary', 'accent'],
  },
  {
    title: 'Surfaces and text',
    roles: [
      'background',
      'foreground',
      'card',
      'cardForeground',
      'popover',
      'popoverForeground',
      'muted',
      'mutedForeground',
      'border',
      'input',
      'ring',
    ],
  },
  {
    title: 'Semantic colors',
    roles: ['destructive', 'destructiveForeground'],
  },
  {
    title: 'Charts',
    roles: ['chart1', 'chart2', 'chart3', 'chart4', 'chart5'],
  },
  {
    title: 'Sidebar',
    roles: [
      'sidebar',
      'sidebarForeground',
      'sidebarBorder',
      'sidebarPrimary',
      'sidebarPrimaryForeground',
      'sidebarAccent',
      'sidebarAccentForeground',
      'sidebarRing',
    ],
  },
] as const;

const TYPE_SCALE = [
  { label: 'Display', className: 'text-4xl font-extrabold tracking-tight' },
  { label: 'Heading', className: 'text-2xl font-bold tracking-tight' },
  { label: 'Body', className: 'text-base' },
  { label: 'Label', className: 'text-sm font-medium' },
  { label: 'Caption', className: 'text-xs text-muted-foreground' },
] as const;

const SPACING_SCALE = [
  { label: '4 px', className: 'w-4' },
  { label: '8 px', className: 'w-8' },
  { label: '12 px', className: 'w-12' },
  { label: '16 px', className: 'w-16' },
  { label: '24 px', className: 'w-24' },
] as const;

function roleClass(role: string) {
  return role.replace(/[A-Z]/g, (letter) => `-${letter.toLowerCase()}`);
}

function Swatch({ role }: { role: string }) {
  const variable = roleClass(role);
  return (
    <div className="min-w-0">
      <div
        className="h-14 rounded-md border"
        style={{ backgroundColor: `hsl(var(--${variable}))` }}
      />
      <p className="mt-2 truncate text-xs font-medium">{role}</p>
    </div>
  );
}

export function BrandPage() {
  return (
    <div className="space-y-6">
      <section className="rounded-xl border bg-card p-6 text-card-foreground">
        <h2 className="text-sm font-semibold">Primary logo</h2>
        <p className="mt-1 text-sm text-muted-foreground">
          The current Fibra app wordmark, retained from its public assets.
        </p>
        <div className="mt-5 flex min-h-32 items-center justify-center rounded-lg border bg-muted/40 p-6">
          <img
            src={`${import.meta.env.BASE_URL}fibra-logo.png`}
            alt="Fibra"
            className="h-auto w-full max-w-sm object-contain"
          />
        </div>
      </section>
      <section className="rounded-xl border bg-card p-6 text-card-foreground">
        <h2 className="text-sm font-semibold">Favicon</h2>
        <p className="mt-1 text-sm text-muted-foreground">
          The application favicon is shown at its original 512 by 512 size.
        </p>
        <div className="mt-5 flex items-center gap-4">
          <img
            src={`${import.meta.env.BASE_URL}fibra-favicon.png`}
            alt="Fibra favicon"
            className="h-16 w-16 rounded-lg border"
          />
          <span className="text-xs text-muted-foreground">512 × 512 px</span>
        </div>
      </section>
    </div>
  );
}

export function OverviewPage() {
  return (
    <div className="space-y-6">
      <section className="rounded-xl border bg-card p-6 text-card-foreground">
        <h2 className="text-xs font-semibold uppercase tracking-[0.12em] text-muted-foreground">
          Core palette
        </h2>
        <div className="mt-4 grid grid-cols-3 gap-4">
          {CORE_SWATCHES.map((swatch) => (
            <div key={swatch.name}>
              <Swatch role={swatch.name} />
              <p className="mt-1 text-xs text-muted-foreground">
                {swatch.label}
              </p>
            </div>
          ))}
        </div>
      </section>

      <section className="rounded-xl border bg-card p-6 text-card-foreground">
        <h2 className="text-xs font-semibold uppercase tracking-[0.12em] text-muted-foreground">
          Component snapshot
        </h2>
        <p className="mt-2 text-sm text-muted-foreground">
          A sample of the Fibra component library. Open individual component
          pages for full states and interactions.
        </p>
        <div className="mt-5 flex flex-wrap items-center gap-3">
          <Button>Primary action</Button>
          <Button variant="outline">Outline action</Button>
          <Button variant="secondary">Secondary</Button>
        </div>
        <div className="mt-6 grid gap-2 sm:max-w-md">
          <Label htmlFor="overview-network-name">Network name</Label>
          <Input id="overview-network-name" placeholder="Enter a network name" />
        </div>
        <div className="my-6 flex h-5 items-center gap-4 text-sm">
          <span>Demarcation</span>
          <Separator orientation="vertical" />
          <span>ODP group</span>
        </div>
        <TooltipProvider>
          <Tooltip>
            <TooltipTrigger asChild>
              <Button variant="outline" size="icon" aria-label="More information">
                <Info aria-hidden="true" />
              </Button>
            </TooltipTrigger>
            <TooltipContent>Provider-published network detail</TooltipContent>
          </Tooltip>
        </TooltipProvider>
      </section>

      <section className="rounded-xl border bg-card p-6 text-card-foreground">
        <h2 className="text-xs font-semibold uppercase tracking-[0.12em] text-muted-foreground">
          Source-derived guidance
        </h2>
        <div className="mt-4">
          <Guidelines
            items={[
              {
                kind: 'do',
                text: 'Use clear blue for primary actions, cyan for supporting accents, and pale blue for product surfaces.',
              },
              {
                kind: 'do',
                text: 'Use Space Grotesk for interface text, Instrument Serif for editorial emphasis, and DM Mono for compact technical labels.',
              },
            ]}
          />
        </div>
      </section>
    </div>
  );
}

export function ColorsPage() {
  return (
    <div className="space-y-8">
      {COLOR_GROUPS.map((group) => (
        <section
          key={group.title}
          className="rounded-xl border bg-card p-6 text-card-foreground"
        >
          <h2 className="font-semibold">{group.title}</h2>
          <div className="mt-4 grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-5">
            {group.roles.map((role) => (
              <Swatch key={role} role={role} />
            ))}
          </div>
        </section>
      ))}
      <section className="rounded-xl border bg-card p-6 text-card-foreground">
        <h2 className="font-semibold">Color guidance</h2>
        <div className="mt-3">
          <Guidelines
            items={[
              {
                kind: 'do',
                text: 'Use the named semantic roles so foregrounds and surfaces stay paired in both themes.',
              },
            ]}
          />
        </div>
      </section>
    </div>
  );
}

export function FontsPage() {
  return (
    <div className="space-y-6">
      <section className="space-y-5 rounded-xl border bg-card p-6 text-card-foreground">
        <div>
          <h2 className="text-xs font-semibold uppercase tracking-[0.12em] text-muted-foreground">
            Font families
          </h2>
          <p className="mt-3 text-3xl font-semibold">Space Grotesk interface text</p>
          <p className="mt-2 font-serif text-2xl">Instrument Serif editorial sample</p>
          <p className="mt-2 font-mono text-sm">DM MONO / ODP-KMG-014</p>
        </div>
        <div className="border-t pt-5">
          <h2 className="text-xs font-semibold uppercase tracking-[0.12em] text-muted-foreground">
            Type scale
          </h2>
          <div className="mt-4 space-y-4">
            {TYPE_SCALE.map((entry) => (
              <div
                key={entry.label}
                className="grid gap-2 sm:grid-cols-[88px_1fr]"
              >
                <span className="pt-1 text-xs font-medium uppercase tracking-wide text-muted-foreground">
                  {entry.label}
                </span>
                <p className={entry.className}>Fiber access, made findable.</p>
              </div>
            ))}
          </div>
        </div>
      </section>
      <section className="rounded-xl border bg-card p-6 text-card-foreground">
        <h2 className="font-semibold">Typography guidance</h2>
        <div className="mt-3">
          <Guidelines
            items={[
              {
                kind: 'do',
                text: 'Reserve DM Mono for codes and the small uppercase metadata labels used in the app.',
              },
            ]}
          />
        </div>
      </section>
    </div>
  );
}

export function LayoutPage() {
  return (
    <div className="grid gap-4 lg:grid-cols-2">
      <section className="rounded-xl border bg-card p-6 text-card-foreground">
        <h2 className="font-semibold">Spacing</h2>
        <p className="mt-1 text-sm text-muted-foreground">
          Base step: 0.25rem (4px).
        </p>
        <div className="mt-6 space-y-4">
          {SPACING_SCALE.map((space) => (
            <div key={space.label} className="flex items-center gap-4">
              <span className="w-10 text-xs text-muted-foreground">
                {space.label}
              </span>
              <div className={`h-3 rounded-full bg-primary ${space.className}`} />
            </div>
          ))}
        </div>
      </section>
      <section className="rounded-xl border bg-card p-6 text-card-foreground">
        <h2 className="font-semibold">Radius</h2>
        <p className="mt-1 text-sm text-muted-foreground">
          Base radius: 0.5rem (8px).
        </p>
        <div className="mt-6 grid grid-cols-2 gap-4">
          {[
            { label: 'Small', className: 'rounded-sm' },
            { label: 'Medium', className: 'rounded-md' },
            { label: 'Large', className: 'rounded-lg' },
            { label: 'Extra large', className: 'rounded-xl' },
          ].map((radius) => (
            <div
              key={radius.label}
              className={`flex h-24 items-end border bg-muted p-3 ${radius.className}`}
            >
              <span className="text-xs font-medium">{radius.label}</span>
            </div>
          ))}
        </div>
      </section>
      <section className="rounded-xl border bg-card p-6 text-card-foreground lg:col-span-2">
        <h2 className="font-semibold">Layout guidance</h2>
        <div className="mt-3">
          <Guidelines
            items={[
              {
                kind: 'do',
                text: 'Build spacing from the 4px base step; derive corner treatments from the 8px base radius.',
              },
            ]}
          />
        </div>
      </section>
    </div>
  );
}
