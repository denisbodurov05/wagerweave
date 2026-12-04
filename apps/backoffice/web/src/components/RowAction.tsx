import Link from 'next/link';
import type { LucideIcon } from 'lucide-react';

type Props = {
  label: string;
  context?: string;
  icon: LucideIcon;
  danger?: boolean;
} & (
  | { href: string; onClick?: never; disabled?: never }
  | { href?: never; onClick: () => void; disabled?: boolean }
);

export function RowAction({ label, context, icon: Icon, danger, ...action }: Props) {
  const props = {
    className: `button compact row-action ${danger ? 'danger-outline' : 'secondary'}`,
    'aria-label': context ? `${label} for ${context}` : label,
  };
  const content = (
    <>
      <Icon size={15} aria-hidden="true" />
      {label}
    </>
  );
  return action.href !== undefined ? (
    <Link href={action.href} {...props}>
      {content}
    </Link>
  ) : (
    <button type="button" onClick={action.onClick} disabled={action.disabled} {...props}>
      {content}
    </button>
  );
}
