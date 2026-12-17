import { toast } from 'sonner';
import { Button } from '../../components/ui/button';
import { Toaster } from '../../components/ui/sonner';

export function SonnerDemo() {
  return (
    <div className="flex flex-wrap gap-2">
      <Toaster position="top-right" />
      <Button
        onClick={() =>
          toast.success('Coverage settings saved', {
            description: 'Your provider search preferences are up to date.',
          })
        }
      >
        Show success
      </Button>
      <Button
        variant="outline"
        onClick={() =>
          toast.error('Could not refresh coverage', {
            description: 'Check your connection and try again.',
          })
        }
      >
        Show error
      </Button>
    </div>
  );
}
