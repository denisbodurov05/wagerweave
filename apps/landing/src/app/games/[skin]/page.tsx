import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { GameDetail } from '../../../components/GameDetail';
import { slots } from '../../../data/games';

type Props = { params: Promise<{ skin: string }> };

export function generateStaticParams() {
  return slots.map(({ theme }) => ({ skin: theme }));
}

async function findSlot(params: Props['params']) {
  const { skin } = await params;
  const slot = slots.find(({ theme }) => theme === skin);
  if (!slot) notFound();
  return slot;
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const slot = await findSlot(params);
  return { title: `${slot.name} — Play the demo`, description: slot.description };
}

export default async function SlotPage({ params }: Props) {
  return <GameDetail game={await findSlot(params)} />;
}
