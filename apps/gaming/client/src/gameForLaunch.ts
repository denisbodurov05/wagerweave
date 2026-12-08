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
    case 'shell':
      return game;
  }
  throw new Error('This game is unavailable.');
}
