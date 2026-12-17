import { Field, FieldContent, FieldDescription, FieldError, FieldGroup, FieldLabel, FieldLegend, FieldSeparator, FieldSet } from '../../components/ui/field';
import { Input } from '../../components/ui/input';

export function FieldDemo() {
  return (
    <FieldGroup className="max-w-lg">
      <FieldSet>
        <FieldLegend>Service location</FieldLegend>
        <Field orientation="horizontal">
          <FieldLabel htmlFor="field-city">City</FieldLabel>
          <FieldContent>
            <Input id="field-city" defaultValue="Jakarta Selatan" />
            <FieldDescription>
              Use the customer installation location for a coverage search.
            </FieldDescription>
          </FieldContent>
        </Field>
        <Field orientation="horizontal">
          <FieldLabel htmlFor="field-postal">Postal code</FieldLabel>
          <FieldContent>
            <Input id="field-postal" inputMode="numeric" placeholder="12345" />
          </FieldContent>
        </Field>
      </FieldSet>
      <FieldSeparator>Optional</FieldSeparator>
      <FieldError errors={[{ message: 'Coordinates are needed for precise serviceability.' }]} />
    </FieldGroup>
  );
}
