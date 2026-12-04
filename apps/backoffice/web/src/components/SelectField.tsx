'use client';

import { Select } from '@base-ui/react/select';
import { Check, ChevronDown } from 'lucide-react';
import { useCallback, useRef, useState } from 'react';

type Option = { value: string; label: string; disabled?: boolean };

type Props = {
  label: string;
  options: readonly Option[];
  name?: string;
  value?: string | null;
  defaultValue?: string;
  disabled?: boolean;
  required?: boolean;
  placeholder?: string;
  onValueChange?: (value: string) => void;
};

export function SelectField({
  label,
  options,
  placeholder = 'Choose an option',
  defaultValue,
  onValueChange,
  ...field
}: Props) {
  const [dialog, setDialog] = useState<HTMLDialogElement | null>(null);
  const actions = useRef<Select.Root.Actions>(null);
  const menuOpen = useRef(false);
  const findDialog = useCallback((trigger: HTMLButtonElement | null) => {
    if (trigger) setDialog(trigger.closest('dialog'));
  }, []);

  return (
    <div
      className="select-field"
      onKeyDownCapture={(event) => {
        if (
          dialog &&
          menuOpen.current &&
          event.key === 'Escape' &&
          !event.nativeEvent.isComposing
        ) {
          event.preventDefault();
          event.stopPropagation();
          actions.current?.close();
        }
      }}
    >
      <Select.Root<string>
        {...field}
        items={options}
        defaultValue={defaultValue ?? options.find((option) => !option.disabled)?.value ?? null}
        modal={false}
        actionsRef={actions}
        onOpenChange={(open) => {
          menuOpen.current = open;
        }}
        onValueChange={(value) => {
          if (value !== null) onValueChange?.(value);
        }}
      >
        <Select.Label className="select-label">{label}</Select.Label>
        <Select.Trigger className="select-control" ref={findDialog}>
          <Select.Value className="select-value">
            {(value) => options.find((option) => option.value === value)?.label ?? placeholder}
          </Select.Value>
          <Select.Icon className="select-chevron">
            <ChevronDown size={16} aria-hidden="true" />
          </Select.Icon>
        </Select.Trigger>
        <Select.Portal container={dialog ?? undefined}>
          <Select.Positioner
            className="select-positioner"
            align="start"
            sideOffset={6}
            alignItemWithTrigger={false}
          >
            <Select.Popup className="select-menu">
              {options.map((option) => (
                <Select.Item
                  key={option.value}
                  value={option.value}
                  disabled={option.disabled}
                  className="select-option"
                >
                  <Select.ItemText>{option.label}</Select.ItemText>
                  <Select.ItemIndicator className="select-check">
                    <Check size={16} aria-hidden="true" />
                  </Select.ItemIndicator>
                </Select.Item>
              ))}
            </Select.Popup>
          </Select.Positioner>
        </Select.Portal>
      </Select.Root>
    </div>
  );
}
