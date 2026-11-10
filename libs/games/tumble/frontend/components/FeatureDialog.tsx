import { useEffect } from 'react';
import { Sparkles } from 'lucide-react';
import { t } from '@wagerweave/frontend-runtime/i18n';
import type { SkinManifest } from '@wagerweave/frontend-runtime/skin';
import profile from '../generated/rules.json';
import type { Prompt } from '../store/game';
import { ControlButton, type Artwork } from './ControlButton';
import { Dialog } from './Dialog';

export function FeatureDialog({
  prompt,
  skin,
  artwork,
  close,
  buy,
  autoClose,
}: {
  prompt: Prompt;
  skin: SkinManifest;
  artwork: Artwork;
  close: () => void;
  buy: () => void;
  autoClose: boolean;
}) {
  useEffect(() => {
    if (!autoClose) return;
    const timer = setTimeout(close, 3500);
    return () => clearTimeout(timer);
  }, [autoClose, close]);

  const purchase = prompt.kind === 'featureBuyConfirm';
  const intro = prompt.kind === 'freeSpinsIntro';
  const outro = prompt.kind === 'freeSpinsOutro';
  const config = skin.modals?.[prompt.kind];
  const scatter = skin.symbols.map[profile.scatterId];
  const multiplier = skin.symbols.multiplierImage;
  const scatterArt = artwork(
    scatter?.image
      ? { asset: scatter.image }
      : { atlas: skin.symbols.atlasUrl, frame: scatter?.frame },
  );
  const emblem = outro && multiplier ? (artwork({ asset: multiplier }) ?? scatterArt) : scatterArt;
  const hintKey = intro
    ? 'modal.freeSpinsIntro.hint'
    : prompt.values.spins === 1
      ? 'modal.freeSpinsOutro.oneSpin'
      : 'modal.freeSpinsOutro.hint';

  return (
    <Dialog
      title={t(
        config?.titleKey ?? (purchase ? 'modal.featureBuy.title' : `modal.${prompt.kind}.title`),
      )}
      close={close}
      className={autoClose ? 'ww-feature-dialog ww-replay-payout' : 'ww-feature-dialog'}
      art={artwork(config)}
      dismissOnSurface={!purchase && config?.continueMode === 'clickAnywhere'}
      modal={!autoClose}
    >
      <div className="ww-feature-emblem" aria-hidden="true">
        {emblem && <img src={emblem} alt="" draggable={false} />}
        {outro && <Sparkles className="ww-feature-emblem-mark" />}
      </div>
      {purchase ? (
        <>
          <div className="ww-feature-purchase-summary">
            <div className="ww-feature-value">
              <strong>{prompt.values.spins}</strong>
              <span>{t('modal.featureBuy.spins')}</span>
            </div>
            <div className="ww-feature-value">
              <strong>{prompt.values.cost}</strong>
              <span>{t('modal.featureBuy.cost')}</span>
            </div>
          </div>
          <p className="ww-feature-description">{t('modal.featureBuy.hint')}</p>
          <div className="ww-feature-purchase-actions">
            <ControlButton
              className="ww-secondary"
              label={t('modal.featureBuy.cancel')}
              art={artwork(config?.noButton)}
              data-dialog-autofocus
              onClick={close}
            >
              {t('modal.featureBuy.cancel')}
            </ControlButton>
            <ControlButton
              className="ww-primary"
              label={t('modal.featureBuy.confirm')}
              art={artwork(config?.yesButton)}
              onClick={buy}
            >
              {t('modal.featureBuy.confirm')}
            </ControlButton>
          </div>
        </>
      ) : (
        <>
          <div className="ww-feature-value">
            <strong>{intro ? prompt.values.spins : prompt.values.amount}</strong>
            <span>
              {t(intro ? 'modal.freeSpinsIntro.awarded' : 'modal.freeSpinsOutro.winnings')}
            </span>
          </div>
          <p className="ww-feature-description">{t(hintKey, prompt.values)}</p>
          {!autoClose && (
            <button
              type="button"
              className="ww-primary ww-feature-continue"
              data-dialog-autofocus
              onClick={close}
            >
              {t(intro ? 'modal.freeSpinsIntro.start' : 'modal.continue')}
            </button>
          )}
        </>
      )}
    </Dialog>
  );
}
