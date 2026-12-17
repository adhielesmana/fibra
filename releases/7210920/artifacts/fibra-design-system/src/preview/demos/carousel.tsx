import {
  Carousel,
  CarouselContent,
  CarouselItem,
  CarouselNext,
  CarouselPrevious,
} from '../../components/ui/carousel';

const areas = [
  { code: 'ODP-KMG-014', location: 'Kuningan · 12 open ports' },
  { code: 'ODP-SNY-022', location: 'Senayan · 8 open ports' },
  { code: 'ODP-MRG-006', location: 'Mampang · 5 open ports' },
];

export function CarouselDemo() {
  return (
    <Carousel className="mx-12" opts={{ align: 'start' }}>
      <CarouselContent>
        {areas.map((area) => (
          <CarouselItem key={area.code} className="md:basis-1/2">
            <article className="grid min-h-40 content-between gap-4 rounded-lg border bg-card p-5">
              <div>
                <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
                  Available network
                </p>
                <h3 className="mt-2 font-semibold">{area.code}</h3>
              </div>
              <p className="text-sm text-muted-foreground">{area.location}</p>
            </article>
          </CarouselItem>
        ))}
      </CarouselContent>
      <CarouselPrevious aria-label="Previous network" />
      <CarouselNext aria-label="Next network" />
    </Carousel>
  );
}
