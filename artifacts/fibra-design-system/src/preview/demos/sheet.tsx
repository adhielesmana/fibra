import { Button } from '../../components/ui/button';
import {
  Sheet,
  SheetClose,
  SheetContent,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from '../../components/ui/sheet';

export function SheetDemo() {
  return (
    <div className="rounded-xl border bg-card p-6">
      <Sheet>
        <SheetTrigger asChild>
          <Button variant="outline">Open network details</Button>
        </SheetTrigger>
        <SheetContent side="right">
          <SheetHeader>
            <SheetTitle>ODP-KMG-014</SheetTitle>
            <SheetDescription>
              Network details from the provider inventory.
            </SheetDescription>
          </SheetHeader>
          <div className="py-6 text-sm">
            <p>Central Kuningan</p>
            <p className="mt-2 text-muted-foreground">
              12 of 16 ports available
            </p>
          </div>
          <SheetFooter>
            <SheetClose asChild>
              <Button>Done</Button>
            </SheetClose>
          </SheetFooter>
        </SheetContent>
      </Sheet>
    </div>
  );
}
