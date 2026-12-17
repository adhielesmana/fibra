import { Button } from '../../components/ui/button';
import { Toaster } from '../../components/ui/toaster';
import { toast } from '../../hooks/use-toast';

export function ToastDemo() {
  return (
    <div className="space-y-4 rounded-xl border bg-card p-6">
      <div>
        <h3 className="font-semibold">Toast notifications</h3>
        <p className="mt-1 text-sm text-muted-foreground">
          Trigger a standard or destructive message. Toasts dismiss automatically or with the close control.
        </p>
      </div>
      <div className="flex flex-wrap gap-3">
        <Button
          onClick={() =>
            toast({
              title: 'Port request submitted',
              description: 'ODP-KMG-014 · Port 08 is awaiting provider review.',
            })
          }
        >
          Show success
        </Button>
        <Button
          variant="outline"
          onClick={() =>
            toast({
              variant: 'destructive',
              title: 'Could not save changes',
              description: 'Check your connection and try again.',
            })
          }
        >
          Show error
        </Button>
      </div>
      <Toaster />
    </div>
  );
}
