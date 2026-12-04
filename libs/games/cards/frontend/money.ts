const moneyFormat = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' });

export function money(minor: bigint | number) {
  return moneyFormat.format(Number(minor) / 100);
}
