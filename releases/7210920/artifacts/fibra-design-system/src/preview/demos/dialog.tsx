import { Button } from '../../components/ui/button';
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '../../components/ui/dialog';

export function DialogDemo() {
  return (
    <div className="rounded-xl border bg-card p-6">
      <Dialog>
        <DialogTrigger asChild>
          <Button>Review port request</Button>
        </DialogTrigger>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Confirm port request</DialogTitle>
            <DialogDescription>
              Review the selected ODP and port before continuing.
            </DialogDescription>
          </DialogHeader>
          <div className="rounded-md bg-muted p-4 text-sm">
            ODP-KMG-014 · Port 08
          </div>
          <DialogFooter>
            <DialogClose asChild>
              <Button variant="outline">Cancel</Button>
            </DialogClose>
            <DialogClose asChild>
              <Button>Confirm request</Button>
            </DialogClose>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
