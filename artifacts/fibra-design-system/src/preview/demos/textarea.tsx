import { Stack } from '../parts';
import { Textarea } from '../../components/ui/textarea';

export function TextareaDemo() {
  return (
    <div className="max-w-md space-y-6 rounded-xl border bg-card p-6">
      <Stack label="Default">
        <Textarea
          placeholder="Add an optional note for the provider"
          defaultValue="Please confirm the installation window."
        />
      </Stack>
      <Stack label="States">
        <Textarea
          aria-invalid="true"
          placeholder="Describe the issue"
          defaultValue="The selected port is unavailable."
        />
        <Textarea disabled placeholder="Disabled note" />
      </Stack>
    </div>
  );
}
