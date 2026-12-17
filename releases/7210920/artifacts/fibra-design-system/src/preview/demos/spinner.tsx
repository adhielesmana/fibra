import { Spinner } from '../../components/ui/spinner';

export function SpinnerDemo() {
  return (
    <div className="grid max-w-sm gap-4">
      <div className="flex items-center gap-3 rounded-md border p-4">
        <Spinner />
        <span className="text-sm">Loading provider coverage…</span>
      </div>
      <div className="flex items-center gap-2 text-sm text-muted-foreground">
        <Spinner className="size-5" aria-label="Refreshing invoice data" />
        Refreshing invoices
      </div>
    </div>
  );
}
