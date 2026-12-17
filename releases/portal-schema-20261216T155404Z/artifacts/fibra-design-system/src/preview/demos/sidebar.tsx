import { useState } from 'react';
import { Home, MapPin, Receipt } from 'lucide-react';
import { Button } from '../../components/ui/button';
import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarGroup,
  SidebarGroupLabel,
  SidebarHeader,
  SidebarInset,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarProvider,
  SidebarSeparator,
  SidebarTrigger,
} from '../../components/ui/sidebar';

export function SidebarDemo() {
  const [expanded, setExpanded] = useState(true);

  return (
    <div className="max-w-3xl overflow-hidden rounded-lg border">
      <SidebarProvider
        open={expanded}
        onOpenChange={setExpanded}
        className="h-[380px] min-h-0"
      >
        <Sidebar
          collapsible="none"
          className={`border-r transition-[width] ${expanded ? 'w-56' : 'w-14'}`}
        >
          <SidebarHeader>
            {expanded && (
              <div className="px-2 py-1 text-sm font-semibold">Fibra workspace</div>
            )}
          </SidebarHeader>
          <SidebarSeparator />
          <SidebarContent>
            <SidebarGroup>
              <SidebarGroupLabel>Marketplace</SidebarGroupLabel>
              <SidebarMenu>
                <SidebarMenuItem>
                  <SidebarMenuButton isActive>
                    <Home />
                    {expanded && <span>Overview</span>}
                  </SidebarMenuButton>
                </SidebarMenuItem>
                <SidebarMenuItem>
                  <SidebarMenuButton>
                    <MapPin />
                    {expanded && <span>Coverage</span>}
                  </SidebarMenuButton>
                </SidebarMenuItem>
                <SidebarMenuItem>
                  <SidebarMenuButton>
                    <Receipt />
                    {expanded && <span>Invoices</span>}
                  </SidebarMenuButton>
                </SidebarMenuItem>
              </SidebarMenu>
            </SidebarGroup>
          </SidebarContent>
          <SidebarFooter>
            {expanded && (
              <div className="rounded-md bg-sidebar-accent p-2 text-xs">
                ISP workspace
              </div>
            )}
          </SidebarFooter>
        </Sidebar>
        <SidebarInset className="min-w-0">
          <header className="flex h-12 items-center gap-2 border-b px-3">
            <SidebarTrigger />
            <span className="text-sm font-medium">Coverage overview</span>
          </header>
          <main className="grid content-start gap-3 p-4">
            <h3 className="text-base font-semibold">Provider availability</h3>
            <p className="text-sm text-muted-foreground">
              Review nearby capacity and recurring prices.
            </p>
            <Button className="w-fit" size="sm" variant="outline">
              Search coverage
            </Button>
          </main>
        </SidebarInset>
      </SidebarProvider>
    </div>
  );
}
