import { read } from '../../lib/api';

interface WalletTransaction {
  reference: string;
  playerReference: string;
  roundId: string | null;
  kind: string;
  amountMinor: string;
  balanceAfterMinor: string | null;
  state: string;
  createdAt: string;
}

export const readTransactions = read<{ rows: WalletTransaction[]; cursor: string }>;
