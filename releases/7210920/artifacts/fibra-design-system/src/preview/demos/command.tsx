import { useState } from 'react';
import {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
  CommandShortcut,
} from '../../components/ui/command';

const options = [
  { value: 'inventory', label: 'Network inventory', shortcut: 'I' },
  { value: 'coverage', label: 'Search coverage', shortcut: 'C' },
  { value: 'billing', label: 'Open invoices', shortcut: 'B' },
];

export function CommandDemo() {
  const [selection, setSelection] = useState('Choose a workspace action');

  return (
    <div className="grid max-w-lg gap-3">
      <p className="text-sm text-muted-foreground" aria-live="polite">
        {selection}
      </p>
      <Command className="rounded-lg border shadow-sm">
        <CommandInput placeholder="Search Fibra actions…" />
        <CommandList>
          <CommandEmpty>No matching action.</CommandEmpty>
          <CommandGroup heading="Workspace">
            {options.map((option) => (
              <CommandItem
                key={option.value}
                value={option.value}
                onSelect={() => setSelection(option.label)}
              >
                {option.label}
                <CommandShortcut>⌘ {option.shortcut}</CommandShortcut>
              </CommandItem>
            ))}
          </CommandGroup>
        </CommandList>
      </Command>
    </div>
  );
}
