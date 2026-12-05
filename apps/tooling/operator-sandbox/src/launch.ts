export async function requestLaunch(offerKey: string, playerReference: string) {
  const response = await fetch('/api/launches', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ offerKey, playerReference }),
    signal: AbortSignal.timeout(10_000),
  });
  if (!response.ok) throw new Error('The mock operator rejected the launch.');

  const { launchUrl } = await response.json();
  const url = new URL(launchUrl);
  if (url.protocol !== 'http:' && url.protocol !== 'https:') {
    throw new Error('The mock operator returned an invalid game URL.');
  }
  return url.href;
}
