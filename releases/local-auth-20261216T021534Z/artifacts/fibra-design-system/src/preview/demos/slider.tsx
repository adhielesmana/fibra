import { useState } from 'react';
import { Slider } from '../../components/ui/slider';

export function SliderDemo() {
  const [distance, setDistance] = useState(12);

  return (
    <div className="grid max-w-sm gap-4">
      <div className="flex items-center justify-between text-sm">
        <label htmlFor="coverage-distance">Maximum coverage distance</label>
        <span className="font-medium tabular-nums">{distance} km</span>
      </div>
      <Slider
        id="coverage-distance"
        value={[distance]}
        onValueChange={([value]) => value !== undefined && setDistance(value)}
        min={1}
        max={30}
        step={1}
        aria-label="Maximum coverage distance in kilometers"
      />
      <div className="flex justify-between text-xs text-muted-foreground">
        <span>1 km</span>
        <span>30 km</span>
      </div>
    </div>
  );
}
