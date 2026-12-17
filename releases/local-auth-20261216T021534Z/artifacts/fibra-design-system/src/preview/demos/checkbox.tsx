import { useState } from 'react';
import { Checkbox } from '../../components/ui/checkbox';

export function CheckboxDemo() {
  const [selected, setSelected] = useState(true);

  return (
    <div className="grid max-w-sm gap-4">
      <label className="flex items-start gap-3 rounded-lg border p-4">
        <Checkbox
          checked={selected}
          onCheckedChange={(value) => setSelected(value === true)}
          aria-labelledby="inventory-selection-title"
        />
        <span className="grid gap-1">
          <span id="inventory-selection-title" className="text-sm font-medium">
            Include available ODPs
          </span>
          <span className="text-sm text-muted-foreground">
            Show only network points with ports ready for subscription.
          </span>
        </span>
      </label>
      <p className="text-xs text-muted-foreground" aria-live="polite">
        Filter is {selected ? 'on' : 'off'}.
      </p>
    </div>
  );
}
