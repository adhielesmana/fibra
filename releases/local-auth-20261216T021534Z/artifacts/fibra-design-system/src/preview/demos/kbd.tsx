import { Kbd, KbdGroup } from '../../components/ui/kbd';

export function KbdDemo() {
  return (
    <div className="grid max-w-sm gap-4">
      <div className="flex items-center justify-between rounded-md border p-3 text-sm">
        <span>Search marketplace</span>
        <KbdGroup>
          <Kbd>⌘</Kbd>
          <Kbd>K</Kbd>
        </KbdGroup>
      </div>
      <p className="text-sm text-muted-foreground">
        Keyboard hints use the semantic <code>&lt;kbd&gt;</code> element.
      </p>
    </div>
  );
}
