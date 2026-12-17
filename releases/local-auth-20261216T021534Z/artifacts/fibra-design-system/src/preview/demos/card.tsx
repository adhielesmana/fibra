import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from '../../components/ui/card';
import { Button } from '../../components/ui/button';

export function CardDemo() {
  return (
    <div className="grid gap-4 md:grid-cols-2">
      <Card>
        <CardHeader>
          <CardTitle>Coverage summary</CardTitle>
          <CardDescription>Published FTTH availability</CardDescription>
        </CardHeader>
        <CardContent>
          <p className="text-3xl font-semibold">1,248</p>
          <p className="mt-1 text-sm text-muted-foreground">Available ports</p>
        </CardContent>
      </Card>
      <Card>
        <CardHeader>
          <CardTitle>ODP-KMG-014</CardTitle>
          <CardDescription>Provider network detail</CardDescription>
        </CardHeader>
        <CardContent>
          <p className="text-sm">Central Kuningan · 12 of 16 ports available</p>
        </CardContent>
        <CardFooter>
          <Button variant="outline">Review network</Button>
        </CardFooter>
      </Card>
    </div>
  );
}
