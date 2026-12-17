import { ArrowRight, Loader2, Mail } from 'lucide-react';
import { Button } from '../../components/ui/button';
import { Guidelines, Row } from '../parts';

export function ButtonDemo() {
  return (
    <div className="space-y-6 rounded-xl border bg-card p-6 text-card-foreground">
      <Row label="Variants">
        <Button>Default</Button>
        <Button variant="secondary">Secondary</Button>
        <Button variant="outline">Outline</Button>
        <Button variant="ghost">Ghost</Button>
        <Button variant="link">Link</Button>
        <Button variant="destructive">Destructive</Button>
      </Row>
      <Row label="Sizes">
        <Button size="sm">Small</Button>
        <Button size="default">Default</Button>
        <Button size="lg">Large</Button>
        <Button size="icon" aria-label="Mail">
          <Mail />
        </Button>
      </Row>
      <Row label="With icon">
        <Button>
          <Mail /> Email
        </Button>
        <Button variant="secondary">
          Continue <ArrowRight />
        </Button>
      </Row>
      <Row label="As a link">
        <Button asChild variant="outline">
          <a href="#page=overview">Open the overview</a>
        </Button>
      </Row>
      <Row label="States">
        <Button disabled>Disabled</Button>
        <Button disabled>
          <Loader2 className="animate-spin" /> Loading
        </Button>
      </Row>
      <div className="border-t pt-5">
        <h2 className="text-sm font-semibold">Source guidance</h2>
        <div className="mt-3">
          <Guidelines
            items={[
              {
                kind: 'do',
                text: 'Use the primary role and border for the default action.',
              },
              {
                kind: 'do',
                text: 'Use outline buttons on the surrounding surface; the variant inherits the current text color.',
              },
            ]}
          />
        </div>
      </div>
    </div>
  );
}
