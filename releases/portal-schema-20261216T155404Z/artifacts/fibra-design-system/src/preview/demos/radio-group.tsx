import { useState } from 'react';
import { Label } from '../../components/ui/label';
import {
  RadioGroup,
  RadioGroupItem,
} from '../../components/ui/radio-group';

const plans = [
  { id: 'basic', name: 'Basic', detail: 'IDR 225,000 / month' },
  { id: 'plus', name: 'Plus', detail: 'IDR 275,000 / month' },
  { id: 'pro', name: 'Pro', detail: 'IDR 350,000 / month' },
];

export function RadioGroupDemo() {
  const [plan, setPlan] = useState('plus');

  return (
    <RadioGroup
      value={plan}
      onValueChange={setPlan}
      className="max-w-sm gap-3"
      aria-label="Provider plan"
    >
      {plans.map((option) => (
        <div
          key={option.id}
          className="flex items-center gap-3 rounded-md border p-3"
        >
          <RadioGroupItem value={option.id} id={`plan-${option.id}`} />
          <Label
            htmlFor={`plan-${option.id}`}
            className="flex flex-1 cursor-pointer items-center justify-between gap-3"
          >
            <span className="font-medium">{option.name}</span>
            <span className="text-xs text-muted-foreground">{option.detail}</span>
          </Label>
        </div>
      ))}
      <p className="text-xs text-muted-foreground" aria-live="polite">
        Selected plan: {plans.find((option) => option.id === plan)?.name}
      </p>
    </RadioGroup>
  );
}
