import {
  Bar,
  BarChart,
  CartesianGrid,
  XAxis,
} from 'recharts';
import {
  ChartContainer,
  ChartTooltip,
  ChartTooltipContent,
  type ChartConfig,
} from '../../components/ui/chart';

const chartConfig = {
  ports: {
    label: 'Available ports',
    color: '#1766d5',
  },
} satisfies ChartConfig;

const availability = [
  { month: 'Jan', ports: 42 },
  { month: 'Feb', ports: 51 },
  { month: 'Mar', ports: 48 },
  { month: 'Apr', ports: 64 },
];

export function ChartDemo() {
  return (
    <div className="grid gap-3">
      <p className="text-sm text-muted-foreground">
        Illustrative available-port counts by month.
      </p>
      <ChartContainer config={chartConfig} className="min-h-[220px] w-full">
        <BarChart
          accessibilityLayer
          data={availability}
          margin={{ left: 4, right: 4 }}
        >
          <CartesianGrid vertical={false} />
          <XAxis dataKey="month" tickLine={false} axisLine={false} />
          <ChartTooltip cursor={false} content={<ChartTooltipContent />} />
          <Bar
            dataKey="ports"
            fill="var(--color-ports)"
            radius={4}
            maxBarSize={48}
          />
        </BarChart>
      </ChartContainer>
    </div>
  );
}
