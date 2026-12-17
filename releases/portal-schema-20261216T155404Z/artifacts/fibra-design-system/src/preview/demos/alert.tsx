import { CircleAlert, CircleCheck } from 'lucide-react';
import {
  Alert,
  AlertDescription,
  AlertTitle,
} from '../../components/ui/alert';

export function AlertDemo() {
  return (
    <div className="grid gap-4">
      <Alert>
        <CircleCheck />
        <AlertTitle>Network details saved</AlertTitle>
        <AlertDescription>
          ODP-KMG-014 is visible to eligible ISP workspaces.
        </AlertDescription>
      </Alert>
      <Alert variant="destructive">
        <CircleAlert />
        <AlertTitle>Transfer needs review</AlertTitle>
        <AlertDescription>
          The bank reference could not be matched to an invoice.
        </AlertDescription>
      </Alert>
    </div>
  );
}
