const form = document.querySelector('#launch-form');
const launch = form.querySelector('button');
const status = document.querySelector('#launch-status');
const preview = document.querySelector('#game-preview');

form.addEventListener('submit', async (event) => {
  event.preventDefault();
  launch.disabled = true;
  status.textContent = 'Requesting a launch link…';
  const { offerKey, playerReference } = Object.fromEntries(new FormData(form));
  try {
    const response = await fetch('/launches', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ offerKey: offerKey.trim(), playerReference: playerReference.trim() }),
    });
    if (!response.ok) {
      status.textContent =
        response.status === 503
          ? 'Set RGS_SANDBOX_OPERATOR_KEY when starting the mock operator.'
          : 'Launch failed. Check that the sandbox is running and the offer is published.';
      return;
    }
    const { launchUrl } = await response.json();
    const game = document.createElement('iframe');
    game.title = 'Tumble slot game';
    game.allow = 'autoplay; fullscreen';
    game.referrerPolicy = 'no-referrer';
    game.src = launchUrl;
    // A fresh document redeems the new token, even when only the URL fragment changes.
    preview.replaceChildren(game);
    status.textContent = `Launch issued for ${playerReference.trim()}.`;
  } catch {
    status.textContent = 'Could not request a launch link. Check the mock operator and try again.';
  } finally {
    launch.disabled = false;
  }
});
