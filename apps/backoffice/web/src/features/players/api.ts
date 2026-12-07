import { read, write } from '../../lib/api';

interface Player {
  id: string;
  reference: string;
  balanceMinor: string | null;
  lastRoundAt: string | null;
}

export const readPlayers = read<{ rows: Player[]; cursor: string }>;

export function revokePlayerSessions(operator: string, playerReference: string) {
  return write<{ revokedCount: number }>(`/operators/${operator}/players/revoke-sessions`, {
    playerReference,
  });
}
