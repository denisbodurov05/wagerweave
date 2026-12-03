import type { Operator } from '../lib/api';

export function OperatorPicker({
  operators,
  selected,
  onChange,
}: {
  operators: Operator[];
  selected: string;
  onChange: (id: string) => void;
}) {
  return (
    <label className="operator-picker">
      Operator
      <select value={selected} onChange={(event) => onChange(event.currentTarget.value)}>
        {!selected && (
          <option value="" disabled>
            Choose an operator
          </option>
        )}
        {operators.map(({ id, key }) => (
          <option key={id} value={id}>
            {key}
          </option>
        ))}
      </select>
    </label>
  );
}
