import {
  HoverCard,
  HoverCardContent,
  HoverCardTrigger,
} from '../../components/ui/hover-card';

export function HoverCardDemo() {
  return (
    <div className="grid gap-3">
      <p className="text-sm text-muted-foreground">
        Hover over the provider name or focus it and press Enter.
      </p>
      <HoverCard openDelay={150}>
        <HoverCardTrigger asChild>
          <button
            type="button"
            className="w-fit font-medium text-primary underline underline-offset-4 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            Nusantara Fiber
          </button>
        </HoverCardTrigger>
        <HoverCardContent>
          <p className="font-semibold">Nusantara Fiber</p>
          <p className="mt-1 text-sm text-muted-foreground">
            Verified network provider · Central Jakarta
          </p>
          <p className="mt-3 text-xs text-muted-foreground">
            24 ODPs · 186 available ports
          </p>
        </HoverCardContent>
      </HoverCard>
    </div>
  );
}
