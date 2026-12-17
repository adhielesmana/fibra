import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { Button } from '../../components/ui/button';
import { Input } from '../../components/ui/input';
import {
  Form,
  FormControl,
  FormDescription,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from '../../components/ui/form';

type CoverageFormValues = { city: string };

export function FormDemo() {
  const [submitted, setSubmitted] = useState('');
  const form = useForm<CoverageFormValues>({
    defaultValues: { city: '' },
    mode: 'onSubmit',
  });

  return (
    <div className="grid max-w-md gap-4">
      <Form {...form}>
        <form
          className="grid gap-4"
          onSubmit={form.handleSubmit(({ city }) => setSubmitted(city))}
        >
          <FormField
            control={form.control}
            name="city"
            rules={{ required: 'Enter a city to search.' }}
            render={({ field }) => (
              <FormItem>
                <FormLabel>Service city</FormLabel>
                <FormControl>
                  <Input placeholder="e.g. Jakarta Selatan" {...field} />
                </FormControl>
                <FormDescription>
                  We use this to narrow available FTTH network points.
                </FormDescription>
                <FormMessage />
              </FormItem>
            )}
          />
          <Button type="submit">Check coverage</Button>
        </form>
      </Form>
      {submitted && (
        <p className="text-sm text-muted-foreground" aria-live="polite">
          Ready to search in {submitted}.
        </p>
      )}
    </div>
  );
}
