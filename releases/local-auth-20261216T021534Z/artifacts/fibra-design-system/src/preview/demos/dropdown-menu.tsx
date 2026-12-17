import { useState } from 'react';
import { Button } from '../../components/ui/button';
import {
  DropdownMenu,
  DropdownMenuCheckboxItem,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSeparator,
  DropdownMenuShortcut,
  DropdownMenuTrigger,
} from '../../components/ui/dropdown-menu';

export function DropdownMenuDemo() {
  const [showAvailable, setShowAvailable] = useState(true);
  const [sort, setSort] = useState('nearest');

  return (
    <div className="grid gap-3 justify-items-start">
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button variant="outline">Marketplace options</Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent className="w-60">
          <DropdownMenuLabel>Coverage results</DropdownMenuLabel>
          <DropdownMenuCheckboxItem
            checked={showAvailable}
            onCheckedChange={setShowAvailable}
          >
            Available ports only
          </DropdownMenuCheckboxItem>
          <DropdownMenuSeparator />
          <DropdownMenuRadioGroup value={sort} onValueChange={setSort}>
            <DropdownMenuRadioItem value="nearest">Nearest first</DropdownMenuRadioItem>
            <DropdownMenuRadioItem value="price">Lowest monthly price</DropdownMenuRadioItem>
          </DropdownMenuRadioGroup>
          <DropdownMenuSeparator />
          <DropdownMenuItem>
            Export results
            <DropdownMenuShortcut>⌘ E</DropdownMenuShortcut>
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
      <p className="text-xs text-muted-foreground" aria-live="polite">
        Showing {showAvailable ? 'available ports' : 'all ports'} · sorted by{' '}
        {sort === 'nearest' ? 'distance' : 'price'}.
      </p>
    </div>
  );
}
