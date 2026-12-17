import { useState } from 'react';
import { AlignLeft, AlignRight, Map, Table2 } from 'lucide-react';
import { Toggle } from '../../components/ui/toggle';

export function ToggleDemo() {
  const [mapSelected, setMapSelected] = useState(true);
  return (
    <div className="space-y-6 rounded-xl border bg-card p-6">
      <div className="space-y-2">
        <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">Variants and sizes</p>
        <div className="flex flex-wrap items-center gap-3">
          <Toggle aria-label="Toggle map view" pressed={mapSelected} onPressedChange={setMapSelected}>
            <Map /> Map view
          </Toggle>
          <Toggle variant="outline" aria-label="Toggle list view">
            <Table2 /> List view
          </Toggle>
          <Toggle size="sm" variant="outline" aria-label="Align left">
            <AlignLeft />
          </Toggle>
          <Toggle size="lg" variant="outline" aria-label="Align right">
            <AlignRight />
          </Toggle>
          <Toggle disabled aria-label="Disabled option">Unavailable</Toggle>
        </div>
      </div>
      <p className="text-sm text-muted-foreground">
        Map view is {mapSelected ? 'selected' : 'not selected'}; toggle controls are keyboard-operable buttons.
      </p>
    </div>
  );
}
