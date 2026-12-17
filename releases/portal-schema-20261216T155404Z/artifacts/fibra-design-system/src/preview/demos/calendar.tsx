import { useState } from 'react';
import { Calendar } from '../../components/ui/calendar';

export function CalendarDemo() {
  const [selected, setSelected] = useState<Date | undefined>(new Date());

  return (
    <div className="grid gap-3 justify-items-start">
      <div className="rounded-lg border bg-card">
        <Calendar
          mode="single"
          selected={selected}
          onSelect={setSelected}
          className="rounded-lg"
        />
      </div>
      <p className="text-sm text-muted-foreground" aria-live="polite">
        Selected service date:{' '}
        {selected
          ? selected.toLocaleDateString(undefined, {
              dateStyle: 'long',
            })
          : 'none'}
      </p>
    </div>
  );
}
