import {
  NavigationMenu,
  NavigationMenuContent,
  NavigationMenuItem,
  NavigationMenuLink,
  NavigationMenuList,
  NavigationMenuTrigger,
} from '../../components/ui/navigation-menu';

export function NavigationMenuDemo() {
  return (
    <NavigationMenu>
      <NavigationMenuList>
        <NavigationMenuItem>
          <NavigationMenuTrigger>Network services</NavigationMenuTrigger>
          <NavigationMenuContent className="min-w-72 rounded-md border bg-popover p-3 shadow-md">
            <NavigationMenuLink
              href="#coverage-search"
              className="block rounded-md p-3 hover:bg-accent focus:bg-accent"
            >
              <span className="block text-sm font-medium">Coverage search</span>
              <span className="mt-1 block text-xs text-muted-foreground">
                Check provider capacity near a customer.
              </span>
            </NavigationMenuLink>
            <NavigationMenuLink
              href="#provider-inventory"
              className="mt-1 block rounded-md p-3 hover:bg-accent focus:bg-accent"
            >
              <span className="block text-sm font-medium">Provider inventory</span>
              <span className="mt-1 block text-xs text-muted-foreground">
                Publish demarcations, ODPs, and prices.
              </span>
            </NavigationMenuLink>
          </NavigationMenuContent>
        </NavigationMenuItem>
        <NavigationMenuItem>
          <NavigationMenuLink
            href="#pricing"
            className="rounded-md px-4 py-2 text-sm font-medium hover:bg-accent"
          >
            Pricing
          </NavigationMenuLink>
        </NavigationMenuItem>
      </NavigationMenuList>
    </NavigationMenu>
  );
}
