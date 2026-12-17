import {
  ResizableHandle,
  ResizablePanel,
  ResizablePanelGroup,
} from '../../components/ui/resizable';

export function ResizableDemo() {
  return (
    <ResizablePanelGroup
      direction="horizontal"
      className="min-h-56 max-w-2xl rounded-lg border"
    >
      <ResizablePanel defaultSize={36} minSize={24}>
        <div className="grid h-full content-start gap-2 p-4">
          <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
            Provider inventory
          </p>
          <p className="text-sm font-medium">ODP-KMG-014</p>
          <p className="text-xs text-muted-foreground">12 available ports</p>
        </div>
      </ResizablePanel>
      <ResizableHandle withHandle />
      <ResizablePanel defaultSize={64} minSize={30}>
        <div className="grid h-full content-start gap-2 bg-muted/30 p-4">
          <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
            Coverage details
          </p>
          <p className="text-sm">
            Drag the divider to resize this provider detail pane.
          </p>
          <p className="text-xs text-muted-foreground">
            Panel boundaries and handle remain keyboard accessible.
          </p>
        </div>
      </ResizablePanel>
    </ResizablePanelGroup>
  );
}
