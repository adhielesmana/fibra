import { useState } from 'react';
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectLabel,
  SelectTrigger,
  SelectValue,
} from '../../components/ui/select';

export function SelectDemo() {
  const [region, setRegion] = useState('jakarta');

  return (
    <div className="grid max-w-xs gap-2">
      <span className="text-sm font-medium">Service region</span>
      <Select value={region} onValueChange={setRegion}>
        <SelectTrigger aria-label="Service region">
          <SelectValue placeholder="Choose a region" />
        </SelectTrigger>
        <SelectContent>
          <SelectGroup>
            <SelectLabel>Indonesia</SelectLabel>
            <SelectItem value="jakarta">Jakarta</SelectItem>
            <SelectItem value="bandung">Bandung</SelectItem>
            <SelectItem value="surabaya">Surabaya</SelectItem>
          </SelectGroup>
        </SelectContent>
      </Select>
      <p className="text-xs text-muted-foreground" aria-live="polite">
        Selected: {region}
      </p>
    </div>
  );
}
