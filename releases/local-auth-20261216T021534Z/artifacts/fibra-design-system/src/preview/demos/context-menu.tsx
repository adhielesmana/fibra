import { useState } from 'react';
import {
  ContextMenu,
  ContextMenuCheckboxItem,
  ContextMenuContent,
  ContextMenuItem,
  ContextMenuLabel,
  ContextMenuRadioGroup,
  ContextMenuRadioItem,
  ContextMenuSeparator,
  ContextMenuTrigger,
} from '../../components/ui/context-menu';

export function ContextMenuDemo() {
  const [showLabels, setShowLabels] = useState(true);
  const [layer, setLayer] = useState('available');

  return (
    <ContextMenu>
      <ContextMenuTrigger asChild>
        <button
          type="button"
          className="grid min-h-36 w-full max-w-lg place-items-center rounded-lg border border-dashed bg-muted/30 p-6 text-center text-sm text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          Right-click this network map area
        </button>
      </ContextMenuTrigger>
      <ContextMenuContent className="w-56">
        <ContextMenuLabel>Map options</ContextMenuLabel>
        <ContextMenuSeparator />
        <ContextMenuCheckboxItem
          checked={showLabels}
          onCheckedChange={setShowLabels}
        >
          Show ODP labels
        </ContextMenuCheckboxItem>
        <ContextMenuSeparator />
        <ContextMenuRadioGroup value={layer} onValueChange={setLayer}>
          <ContextMenuRadioItem value="available">
            Available capacity
          </ContextMenuRadioItem>
          <ContextMenuRadioItem value="groups">ODP groups</ContextMenuRadioItem>
        </ContextMenuRadioGroup>
        <ContextMenuSeparator />
        <ContextMenuItem disabled>Provider-only coordinates</ContextMenuItem>
      </ContextMenuContent>
    </ContextMenu>
  );
}
