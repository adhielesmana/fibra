import { useState } from 'react';
import { Button } from '../../components/ui/button';
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from '../../components/ui/collapsible';

export function CollapsibleDemo() {
  const [open, setOpen] = useState(false);

  return (
    <Collapsible
      open={open}
      onOpenChange={setOpen}
      className="max-w-lg rounded-lg border p-4"
    >
      <div className="flex items-center justify-between gap-4">
        <div>
          <p className="font-medium">ODP-KMG-014</p>
          <p className="text-sm text-muted-foreground">
            Central Kuningan · 12 available ports
          </p>
        </div>
        <CollapsibleTrigger asChild>
          <Button variant="outline" size="sm">
            {open ? 'Hide details' : 'View details'}
          </Button>
        </CollapsibleTrigger>
      </div>
      <CollapsibleContent className="mt-4 border-t pt-4 text-sm text-muted-foreground">
        Connected to DEM-KMG-02. Provider pricing and port availability update
        with the published inventory.
      </CollapsibleContent>
    </Collapsible>
  );
}
