import { ArrowUpRight, Network } from 'lucide-react';
import {
  Item,
  ItemActions,
  ItemContent,
  ItemDescription,
  ItemFooter,
  ItemGroup,
  ItemHeader,
  ItemMedia,
  ItemSeparator,
  ItemTitle,
} from '../../components/ui/item';

export function ItemDemo() {
  return (
    <ItemGroup className="max-w-xl rounded-lg border">
      <Item variant="outline">
        <ItemHeader>
          <span className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
            Provider network
          </span>
          <span className="text-xs text-muted-foreground">Updated today</span>
        </ItemHeader>
        <ItemMedia variant="icon">
          <Network />
        </ItemMedia>
        <ItemContent>
          <ItemTitle>ODP-KMG-014</ItemTitle>
          <ItemDescription>
            Central Kuningan · 12 of 16 ports available
          </ItemDescription>
        </ItemContent>
        <ItemActions>
          <ArrowUpRight className="size-4 text-muted-foreground" />
        </ItemActions>
        <ItemFooter>
          <span className="text-xs text-muted-foreground">Nusantara Fiber</span>
          <span className="text-xs font-medium text-primary">IDR 275,000 / month</span>
        </ItemFooter>
      </Item>
      <ItemSeparator />
      <Item variant="muted" size="sm">
        <ItemContent>
          <ItemTitle>Small item variant</ItemTitle>
          <ItemDescription>Compact supporting row.</ItemDescription>
        </ItemContent>
      </Item>
    </ItemGroup>
  );
}
