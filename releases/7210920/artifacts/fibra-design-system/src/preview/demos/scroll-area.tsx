import { ScrollArea } from '../../components/ui/scroll-area';

const providers = [
  'Nusantara Fiber',
  'MetroLink Networks',
  'Sagara Connect',
  'Cakrawala Fiber',
  'Jalur Data Nusantara',
  'Arunika Broadband',
  'Lintas Kota Fiber',
  'Raya Network',
  'Konektivitas Prima',
  'Sentra Akses',
];

export function ScrollAreaDemo() {
  return (
    <ScrollArea className="h-56 w-full max-w-sm rounded-md border">
      <div className="p-4">
        <h3 className="mb-3 text-sm font-semibold">Nearby providers</h3>
        <div className="grid">
          {providers.map((provider, index) => (
            <div
              key={provider}
              className="flex items-center justify-between border-t py-3 text-sm"
            >
              <span>{provider}</span>
              <span className="text-xs text-muted-foreground">
                {index + 2}.4 km
              </span>
            </div>
          ))}
        </div>
      </div>
    </ScrollArea>
  );
}
