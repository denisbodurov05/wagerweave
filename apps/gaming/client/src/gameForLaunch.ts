export function gameForLaunch(requestedGame: string | null, offerGame?: string) {
  const game = offerGame || requestedGame || 'tumble';
  switch (game) {
    case 'tumble':
    case 'plinko':
    case 'mines':
    case 'spire':
    case 'blackjack':
    case 'hilo':
    case 'wheel':
      return game;
    case 'shell':
      if (!offerGame) return game;
      break;
  }
  throw new Error('This game is unavailable.');
}
