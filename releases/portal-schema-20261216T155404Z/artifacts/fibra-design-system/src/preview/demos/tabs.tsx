import {
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
} from '../../components/ui/tabs';

export function TabsDemo() {
  return (
    <Tabs defaultValue="coverage" className="max-w-lg">
      <TabsList>
        <TabsTrigger value="coverage">Coverage</TabsTrigger>
        <TabsTrigger value="providers">Providers</TabsTrigger>
        <TabsTrigger value="activity">Activity</TabsTrigger>
      </TabsList>
      <TabsContent value="coverage" className="rounded-md border p-4 text-sm">
        Coverage is available across 18 service areas.
      </TabsContent>
      <TabsContent value="providers" className="rounded-md border p-4 text-sm">
        7 verified network providers serve this workspace.
      </TabsContent>
      <TabsContent value="activity" className="rounded-md border p-4 text-sm">
        Last inventory update: today at 09:42.
      </TabsContent>
    </Tabs>
  );
}
