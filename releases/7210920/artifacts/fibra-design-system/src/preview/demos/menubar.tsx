import { useState } from 'react';
import {
  Menubar,
  MenubarCheckboxItem,
  MenubarContent,
  MenubarItem,
  MenubarLabel,
  MenubarMenu,
  MenubarRadioGroup,
  MenubarRadioItem,
  MenubarSeparator,
  MenubarShortcut,
  MenubarTrigger,
} from '../../components/ui/menubar';

export function MenubarDemo() {
  const [showCodes, setShowCodes] = useState(true);
  const [sort, setSort] = useState('distance');

  return (
    <div className="grid gap-3">
      <Menubar>
        <MenubarMenu>
          <MenubarTrigger>View</MenubarTrigger>
          <MenubarContent>
            <MenubarLabel>Marketplace</MenubarLabel>
            <MenubarCheckboxItem
              checked={showCodes}
              onCheckedChange={setShowCodes}
            >
              Show ODP codes
            </MenubarCheckboxItem>
            <MenubarSeparator />
            <MenubarRadioGroup value={sort} onValueChange={setSort}>
              <MenubarRadioItem value="distance">Sort by distance</MenubarRadioItem>
              <MenubarRadioItem value="price">Sort by price</MenubarRadioItem>
            </MenubarRadioGroup>
          </MenubarContent>
        </MenubarMenu>
        <MenubarMenu>
          <MenubarTrigger>Actions</MenubarTrigger>
          <MenubarContent>
            <MenubarItem>
              Export coverage
              <MenubarShortcut>⌘ E</MenubarShortcut>
            </MenubarItem>
          </MenubarContent>
        </MenubarMenu>
      </Menubar>
      <p className="text-xs text-muted-foreground" aria-live="polite">
        ODP codes {showCodes ? 'shown' : 'hidden'} · sorted by{' '}
        {sort === 'distance' ? 'distance' : 'monthly price'}.
      </p>
    </div>
  );
}
