import { Badge } from '../../components/ui/badge';

export function BadgeDemo() {
  return (
    <div className="flex flex-wrap items-center gap-3">
      <Badge>Active network</Badge>
      <Badge variant="secondary">16 ports available</Badge>
      <Badge variant="outline">Awaiting review</Badge>
      <Badge variant="destructive">Payment overdue</Badge>
    </div>
  );
}
