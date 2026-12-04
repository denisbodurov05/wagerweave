import type { Operator } from '../lib/api';
import { SelectField } from './SelectField';

export function OperatorPicker({
  operators,
  selected,
  onChange,
  includeAll = false,
}: {
  operators: Operator[];
  selected: string;
  onChange: (id: string) => void;
  includeAll?: boolean;
}) {
  const options = operators.map(({ id, key }) => ({ value: id, label: key }));
  return (
    <SelectField
      label="Operator"
      placeholder="Choose an operator"
      options={includeAll ? [{ value: '', label: 'All operators' }, ...options] : options}
      value={includeAll || selected ? selected : null}
      onValueChange={onChange}
    />
  );
}
