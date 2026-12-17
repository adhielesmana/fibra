import { Button } from '../../components/ui/button';
import {
  ButtonGroup,
  ButtonGroupSeparator,
  ButtonGroupText,
} from '../../components/ui/button-group';

export function ButtonGroupDemo() {
  return (
    <div className="grid gap-6">
      <div className="grid gap-2">
        <p className="text-sm font-medium">Coverage filters</p>
        <ButtonGroup aria-label="Coverage filter actions">
          <Button variant="outline">All providers</Button>
          <Button variant="outline">Available ports</Button>
          <Button variant="outline">Nearest</Button>
        </ButtonGroup>
      </div>
      <div className="grid gap-2">
        <p className="text-sm font-medium">Grouped context</p>
        <ButtonGroup>
          <ButtonGroupText>ODP-KMG-014</ButtonGroupText>
          <ButtonGroupSeparator />
          <Button variant="outline">Review price</Button>
        </ButtonGroup>
      </div>
      <div className="grid gap-2">
        <p className="text-sm font-medium">Vertical actions</p>
        <ButtonGroup orientation="vertical" aria-label="Inventory actions">
          <Button variant="outline">Edit ODP</Button>
          <Button variant="outline">Manage ports</Button>
        </ButtonGroup>
      </div>
    </div>
  );
}
