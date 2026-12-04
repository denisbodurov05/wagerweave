import type { ComponentProps } from 'react';
import { playableGames } from '../lib/games';
import { SelectField } from './SelectField';

type Props = Omit<ComponentProps<typeof SelectField>, 'label' | 'options'> & { label?: string };
const options = [
  { value: '', label: 'All games' },
  ...playableGames.map((game) => ({ value: game.id, label: game.name })),
];

export function GameFilter({ label = 'Game', ...select }: Props) {
  return <SelectField {...select} label={label} options={options} />;
}
