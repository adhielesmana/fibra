import { useState } from 'react';
import { Label } from '../../components/ui/label';
import { Switch } from '../../components/ui/switch';

export function SwitchDemo() {
  const [reminders, setReminders] = useState(true);

  return (
    <div className="flex max-w-md items-center justify-between rounded-md border p-4">
      <div className="grid gap-1">
        <Label htmlFor="invoice-reminders">Invoice reminders</Label>
        <p className="text-xs text-muted-foreground">
          Email workspace admins before and after the due date.
        </p>
      </div>
      <Switch
        id="invoice-reminders"
        checked={reminders}
        onCheckedChange={setReminders}
        aria-label="Enable invoice reminders"
      />
    </div>
  );
}
