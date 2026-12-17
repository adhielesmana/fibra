import { useState } from 'react';
import { Button } from '../../components/ui/button';
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from '../../components/ui/popover';

export function PopoverDemo() {
  const [region, setRegion] = useState('Jakarta Selatan');

  return (
    <Popover>
      <PopoverTrigger asChild>
        <Button variant="outline">Region: {region}</Button>
      </PopoverTrigger>
      <PopoverContent align="start" className="grid gap-3">
        <div>
          <h3 className="text-sm font-medium">Coverage region</h3>
          <p className="text-xs text-muted-foreground">
            Select a region to narrow provider results.
          </p>
        </div>
        <div className="grid gap-1">
          {['Jakarta Selatan', 'Bandung', 'Surabaya'].map((option) => (
            <Button
              key={option}
              variant={region === option ? 'secondary' : 'ghost'}
              size="sm"
              className="justify-start"
              onClick={() => setRegion(option)}
            >
              {option}
            </Button>
          ))}
        </div>
      </PopoverContent>
    </Popover>
  );
}
