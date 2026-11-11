const english: Record<string, string> = {
  'hud.credit': 'CREDIT',
  'hud.bet': 'BET',
  'hud.win': 'WIN:',
  'hud.freeSpinsLeft': 'Free spins left',
  'controls.spin': 'Spin',
  'controls.autoplay': 'Autoplay',
  'controls.settings': 'Settings',
  'controls.rules': 'Rules',
  'controls.sound': 'Sound',
  'controls.bet': 'Total Bet',
  'controls.close': 'Close',
  'modal.featureBuy.title': 'Buy Feature',
  'modal.featureBuy.spins': 'Free spins',
  'modal.featureBuy.cost': 'Total cost',
  'modal.featureBuy.hint': 'The cost comes out of your demo balance when you confirm.',
  'modal.featureBuy.cancel': 'Cancel',
  'modal.featureBuy.confirm': 'Buy free spins',
  'modal.featureBuy.body': 'Purchase {spins} free spins for {cost}?',
  'modal.freeSpinsIntro.title': 'Free Spins',
  'modal.freeSpinsIntro.awarded': 'Spins awarded',
  'modal.freeSpinsIntro.hint': 'Multipliers can land during your free spins.',
  'modal.freeSpinsIntro.start': 'Start free spins',
  'modal.freeSpinsIntro.body': 'You have won {spins} free spins',
  'modal.freeSpinsOutro.title': 'Feature Complete',
  'modal.freeSpinsOutro.winnings': 'Bonus winnings',
  'modal.freeSpinsOutro.hint': '{spins} free spins played',
  'modal.freeSpinsOutro.oneSpin': '1 free spin played',
  'modal.freeSpinsOutro.body': 'You won {amount} in {spins} free spins',
  'modal.continue': 'Continue',
  'modal.yes': 'Yes',
  'modal.no': 'No',
};

let messages = english;
// A host or future CRM integration supplies the active locale before mounting.
export function setTranslations(overrides: Record<string, string>) {
  messages = { ...english, ...overrides };
}
export function t(
  key: string,
  values: Record<string, string | number> = {},
  fallback = key,
): string {
  return (messages[key] ?? fallback).replace(/\{(\w+)\}/g, (match, name: string) =>
    String(values[name] ?? match),
  );
}
