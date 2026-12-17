import { useState } from 'react';
import { Button } from '../../components/ui/button';
import {
  Drawer,
  DrawerClose,
  DrawerContent,
  DrawerDescription,
  DrawerFooter,
  DrawerHeader,
  DrawerTitle,
  DrawerTrigger,
} from '../../components/ui/drawer';

export function DrawerDemo() {
  const [open, setOpen] = useState(false);

  return (
    <Drawer open={open} onOpenChange={setOpen}>
      <DrawerTrigger asChild>
        <Button>Review port request</Button>
      </DrawerTrigger>
      <DrawerContent>
        <DrawerHeader>
          <DrawerTitle>ODP-KMG-014 · Port 08</DrawerTitle>
          <DrawerDescription>
            Confirm the service location and monthly price before reserving this
            provider port.
          </DrawerDescription>
        </DrawerHeader>
        <div className="px-4 pb-4 text-sm">
          <div className="flex justify-between border-b py-3">
            <span className="text-muted-foreground">Monthly price</span>
            <strong>IDR 275,000</strong>
          </div>
          <div className="flex justify-between py-3">
            <span className="text-muted-foreground">Reservation</span>
            <strong>48 hours</strong>
          </div>
        </div>
        <DrawerFooter>
          <Button onClick={() => setOpen(false)}>Continue</Button>
          <DrawerClose asChild>
            <Button variant="outline">Cancel</Button>
          </DrawerClose>
        </DrawerFooter>
      </DrawerContent>
    </Drawer>
  );
}
