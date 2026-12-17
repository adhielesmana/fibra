import { useState } from 'react';
import { Check, Copy, Search } from 'lucide-react';
import {
  InputGroup,
  InputGroupAddon,
  InputGroupButton,
  InputGroupInput,
  InputGroupText,
  InputGroupTextarea,
} from '../../components/ui/input-group';

export function InputGroupDemo() {
  const [copied, setCopied] = useState(false);

  return (
    <div className="grid max-w-lg gap-5">
      <InputGroup>
        <InputGroupAddon>
          <InputGroupText>IDR</InputGroupText>
        </InputGroupAddon>
        <InputGroupInput aria-label="Monthly port price" defaultValue="275000" />
        <InputGroupAddon align="inline-end">
          <InputGroupText>/ month</InputGroupText>
        </InputGroupAddon>
      </InputGroup>
      <InputGroup>
        <InputGroupAddon>
          <Search aria-hidden="true" />
        </InputGroupAddon>
        <InputGroupInput aria-label="Search ODPs" placeholder="Search ODP code" />
        <InputGroupAddon align="inline-end">
          <InputGroupButton
            size="sm"
            variant="outline"
            onClick={() => setCopied(true)}
          >
            {copied ? <Check /> : <Copy />}
            {copied ? 'Ready' : 'Save filter'}
          </InputGroupButton>
        </InputGroupAddon>
      </InputGroup>
      <InputGroup>
        <InputGroupTextarea
          aria-label="Provider note"
          placeholder="Add a note about this network handoff"
          rows={3}
        />
      </InputGroup>
    </div>
  );
}
