import { useState } from 'react';
import { Button } from '../../components/ui/button';
import { Progress } from '../../components/ui/progress';

export function ProgressDemo() {
  const [value, setValue] = useState(68);

  return (
    <div className="grid max-w-md gap-3">
      <div className="flex items-center justify-between text-sm">
        <span>Installation evidence</span>
        <span className="font-medium tabular-nums">{value}%</span>
      </div>
      <Progress value={value} aria-label="Installation evidence completion" />
      <div className="flex gap-2">
        <Button
          size="sm"
          variant="outline"
          onClick={() => setValue((current) => Math.max(0, current - 10))}
        >
          Remove 10%
        </Button>
        <Button
          size="sm"
          onClick={() => setValue((current) => Math.min(100, current + 10))}
        >
          Add 10%
        </Button>
      </div>
    </div>
  );
}
