import { AspectRatio } from '../../components/ui/aspect-ratio';

export function AspectRatioDemo() {
  return (
    <div className="grid gap-4 md:grid-cols-2">
      <div className="grid gap-2">
        <p className="text-sm font-medium">Service area map · 16:9</p>
        <AspectRatio
          ratio={16 / 9}
          className="overflow-hidden rounded-lg border bg-muted"
        >
          <div className="grid h-full place-items-center bg-gradient-to-br from-sky-100 via-blue-100 to-cyan-200 text-sm font-semibold text-blue-950">
            Approximate FTTH coverage
          </div>
        </AspectRatio>
      </div>
      <div className="grid gap-2">
        <p className="text-sm font-medium">Provider mark · 1:1</p>
        <AspectRatio ratio={1} className="overflow-hidden rounded-lg border">
          <div className="grid h-full place-items-center bg-blue-950 text-2xl font-bold text-white">
            Fibra
          </div>
        </AspectRatio>
      </div>
    </div>
  );
}
