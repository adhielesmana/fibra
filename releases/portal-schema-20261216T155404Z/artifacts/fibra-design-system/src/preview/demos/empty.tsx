import { MapPin, Plus } from 'lucide-react';
import { Button } from '../../components/ui/button';
import {
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from '../../components/ui/empty';

export function EmptyDemo() {
  return (
    <Empty className="min-h-72 rounded-lg border bg-card">
      <EmptyHeader>
        <EmptyMedia variant="icon">
          <MapPin />
        </EmptyMedia>
        <EmptyTitle>No coverage points yet</EmptyTitle>
        <EmptyDescription>
          Add a demarcation or ODP to make your provider network discoverable to
          eligible ISPs.
        </EmptyDescription>
      </EmptyHeader>
      <EmptyContent>
        <Button>
          <Plus />
          Add network point
        </Button>
      </EmptyContent>
    </Empty>
  );
}
