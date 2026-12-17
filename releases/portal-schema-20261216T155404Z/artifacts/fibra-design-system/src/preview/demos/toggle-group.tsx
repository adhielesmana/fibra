import { useState } from 'react';
import { LayoutGrid, List } from 'lucide-react';
import {
  ToggleGroup,
  ToggleGroupItem,
} from '../../components/ui/toggle-group';

export function ToggleGroupDemo() {
  const [layout, setLayout] = useState('list');

  return (
    <div className="grid gap-3">
      <ToggleGroup
        type="single"
        value={layout}
        onValueChange={(next) => next && setLayout(next)}
        aria-label="Coverage results layout"
      >
        <ToggleGroupItem value="list" aria-label="List layout">
          <List className="size-4" />
        </ToggleGroupItem>
        <ToggleGroupItem value="grid" aria-label="Grid layout">
          <LayoutGrid className="size-4" />
        </ToggleGroupItem>
      </ToggleGroup>
      <p className="text-xs text-muted-foreground" aria-live="polite">
        Showing results in {layout} view.
      </p>
    </div>
  );
}
