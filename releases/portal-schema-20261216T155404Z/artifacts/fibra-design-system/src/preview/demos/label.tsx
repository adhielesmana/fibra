import { useState } from 'react';
import { Input } from '../../components/ui/input';
import { Label } from '../../components/ui/label';
import { Stack } from '../parts';

export function LabelDemo() {
  const [disabled, setDisabled] = useState(false);
  return (
    <div className="max-w-md space-y-6 rounded-xl border bg-card p-6 text-card-foreground">
      <Stack label="Label and input">
        <Label htmlFor="label-network-code">Network code</Label>
        <Input id="label-network-code" placeholder="e.g. ODP-KMG-014" />
      </Stack>
      <Stack label="Disabled relationship">
        <label className="flex items-center gap-2 text-sm">
          <input
            type="checkbox"
            checked={disabled}
            onChange={(event) => setDisabled(event.target.checked)}
          />
          Disable the field
        </label>
        <Label htmlFor="label-provider-name">Provider name</Label>
        <Input
          id="label-provider-name"
          placeholder="Provider name"
          disabled={disabled}
        />
      </Stack>
    </div>
  );
}
