import { Application, BlurFilter, Container, Sprite, Text, TextStyle, Texture } from 'pixi.js';
import { assetUrl, loadTextures, spriteTexture } from '@wagerweave/frontend-runtime/assets';
import { AudioEngine } from '@wagerweave/frontend-runtime/audio';
import type { SkinManifest } from '@wagerweave/frontend-runtime/skin';
import { GridRenderer } from './GridRenderer';
import { WinMessage } from './WinMessage';
import { Character } from './Character';
import { placeBoard } from './layout';
import { Animator } from '../animation/Animator';
import { matchPayoutPose, tween, winAnnouncementPose } from '../animation/motion';
import { useGame } from '../store/game';
import type { SpinResponse } from '../api/types';

export class Scene {
  private board = new Container();
  private background?: Sprite;
  private message!: WinMessage;
  private grid!: GridRenderer;
  private animator!: Animator;
  private audio: AudioEngine;
  private popup!: Text;
  private character!: Character;
  private popupRun = 0;
  private unsubscribe: () => void;
  private promptCancel?: () => void;
  private disposed = false;
  private playing = false;
  private rebuilding = false;
  private pendingSkin?: SkinManifest;
  private artworkCache = new Map<string, string>();

  constructor(
    private app: Application,
    private skin: SkinManifest,
    private textures: Map<string, Texture>,
    private skinName: string,
    private winOverlay: HTMLDivElement,
  ) {
    this.audio = new AudioEngine(skin, skinName, useGame.getState().audioMix);
    this.buildPresentation();
    this.unsubscribe = useGame.subscribe((state, previous) => {
      if (state.audioMix !== previous.audioMix) this.audio.setMix(state.audioMix);
      this.message.update(state.displayWin);
    });
  }

  private buildPresentation() {
    const { app, skin, textures } = this;
    const bg = skin.theme.backgroundImage ? textures.get(skin.theme.backgroundImage) : undefined;
    if (bg) {
      this.background = new Sprite(bg);
      if (skin.theme.backgroundBlur)
        this.background.filters = [new BlurFilter({ strength: skin.theme.backgroundBlur })];
      app.stage.addChild(this.background);
    }
    app.stage.addChild(this.board);
    this.grid = new GridRenderer(skin, textures, app.renderer);
    this.grid.setPosition(0, 0);
    this.board.addChild(this.grid.container);
    const logo = skin.layout.logo;
    const logoTexture = logo ? textures.get(logo.image) : undefined;
    const logoSprite = logoTexture ? new Sprite(logoTexture) : undefined;
    if (logoSprite) {
      logoSprite.anchor.set(0.5);
      logoSprite.position.set(
        (skin.layout.board?.width ?? 550) / 2 + (logo?.offsetX ?? 0),
        (skin.layout.board?.height ?? 440) / 2 + (logo?.offsetY ?? -244),
      );
      logoSprite.scale.set(logo?.scale ?? 0.18);
      this.board.addChild(logoSprite);
    }
    this.message = new WinMessage(skin);
    this.message.container.visible = !skin.layout.ui?.readouts?.win;
    this.board.addChild(this.message.container);
    this.character = new Character(skin.layout.character, textures);
    app.stage.addChild(this.character.container);
    this.popup = new Text({
      text: '',
      style: new TextStyle({
        fontFamily: skin.textStyles?.tumbleWinPopup?.fontFamily ?? 'Arial',
        fontWeight: 'bold',
        fontSize: skin.textStyles?.tumbleWinPopup?.fontSize ?? 32,
        fill: skin.textStyles?.tumbleWinPopup?.fill ?? '#ffee00',
        stroke: {
          color: skin.textStyles?.tumbleWinPopup?.stroke ?? '#321000',
          width: skin.textStyles?.tumbleWinPopup?.strokeWidth ?? 4,
        },
      }),
    });
    this.popup.anchor.set(0.5);
    this.popup.x = (skin.layout.board?.width ?? 550) / 2;
    this.popup.visible = false;
    this.board.addChild(this.popup);
    this.message.update(useGame.getState().displayWin);
    this.animator = new Animator(this.grid, skin, this.audio, {
      win: (amount) => useGame.getState().setDisplayWin(amount),
      freeSpinsRemaining: (remaining) => {
        if (this.disposed) return;
        if (logoSprite) logoSprite.visible = remaining === null;
        useGame.getState().setFreeSpinsRemaining(remaining);
      },
      popup: (text) => this.showPopup(text),
      prompt: (kind, values) => this.prompt(kind, values),
      winScreen: (amount, bet) => this.winScreen(amount, bet),
      character: (event) => this.character.trigger(event),
    });
  }

  resize(width: number, height: number, skin: SkinManifest) {
    this.pendingSkin = skin;
    this.app.renderer.resize(width, height);
    if (this.background) {
      const ratio = Math.max(
        width / this.background.texture.width,
        height / this.background.texture.height,
      );
      this.background.scale.set(ratio);
      this.background.position.set(
        (width - this.background.width) / 2,
        (height - this.background.height) / 2,
      );
    }
    const placement = placeBoard(skin, width, height);
    // The active grid keeps its dimensions until the current round finishes.
    const boardWidth = this.skin.layout.board?.width ?? 550;
    const boardHeight = this.skin.layout.board?.height ?? 440;
    const scale = Math.min(placement.width / boardWidth, placement.height / boardHeight);
    this.board.position.set(placement.x + (placement.width - boardWidth * scale) / 2, placement.y);
    this.board.scale.set(scale);
    this.character.resize(width, height);
    if (!this.playing && this.presentationKey(skin) !== this.presentationKey(this.skin))
      void this.applyPresentation();
  }

  private presentationKey(skin: SkinManifest) {
    return JSON.stringify({
      assets: skin.assets,
      theme: skin.theme,
      symbols: skin.symbols,
      board: skin.layout.board,
      logo: skin.layout.logo,
      character: skin.layout.character,
      winMessage: skin.layout.ui?.winMessage,
      textStyles: skin.textStyles,
      timing: skin.timing,
      sounds: skin.sounds,
      winScreens: skin.winScreens,
    });
  }

  // Keep a round's animation stable. Asset/geometry overrides apply at the next idle boundary.
  private async applyPresentation() {
    const next = this.pendingSkin;
    if (this.rebuilding || this.disposed || !next) return;
    this.rebuilding = true;
    useGame.getState().setReady(false);
    let success = false;
    try {
      const textures = await loadTextures(next, this.skinName);
      if (this.disposed) return;
      const symbols = this.grid.currentSymbols;
      this.grid.destroy();
      this.animator.destroy();
      if (JSON.stringify(this.skin.sounds) !== JSON.stringify(next.sounds)) {
        this.audio.destroy();
        this.audio = new AudioEngine(next, this.skinName, useGame.getState().audioMix);
      }
      for (const child of this.app.stage.removeChildren()) child.destroy({ children: true });
      this.board = new Container();
      this.background = undefined;
      this.skin = next;
      this.textures = textures;
      this.artworkCache.clear();
      this.buildPresentation();
      this.grid.drawInstant(symbols);
      this.resize(this.app.screen.width, this.app.screen.height, this.pendingSkin ?? next);
      success = true;
    } catch (error) {
      if (!this.disposed)
        useGame.setState({ error: error instanceof Error ? error.message : 'Skin update failed' });
    } finally {
      this.rebuilding = false;
      if (!this.disposed && success) {
        if (
          this.pendingSkin &&
          this.presentationKey(this.pendingSkin) !== this.presentationKey(this.skin)
        )
          void this.applyPresentation();
        else useGame.getState().setReady(true);
      }
    }
  }

  async play(result: SpinResponse) {
    if (this.playing || this.disposed) return;
    this.playing = true;
    try {
      await this.animator.play(result);
      if (!this.disposed) useGame.getState().finishPlayback();
    } catch (error) {
      if (!this.disposed)
        useGame
          .getState()
          .finishPlayback(error instanceof Error ? error.message : 'Playback failed');
    } finally {
      this.playing = false;
      if (
        !this.disposed &&
        this.pendingSkin &&
        this.presentationKey(this.pendingSkin) !== this.presentationKey(this.skin)
      )
        void this.applyPresentation();
    }
  }

  private showPopup(text: string) {
    const popup = this.popup;
    const run = ++this.popupRun;
    const originY = (this.skin.layout.board?.height ?? 440) / 2;
    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    popup.text = text;
    void tween(
      700,
      (progress) => {
        const pose = matchPayoutPose(progress);
        popup.alpha = pose.alpha;
        popup.scale.set(reducedMotion ? 1 : pose.scale);
        popup.y = originY + (reducedMotion ? 0 : pose.y);
        popup.visible = progress < 1;
      },
      () => !this.disposed && this.popup === popup && this.popupRun === run,
    );
  }

  private prompt(
    kind: 'freeSpinsIntro' | 'freeSpinsOutro',
    values: Record<string, string | number>,
  ) {
    const game = useGame.getState();
    if (game.replaying && kind === 'freeSpinsIntro') return Promise.resolve();
    game.setPrompt({ kind, values });
    return new Promise<void>((resolve) => {
      const unsubscribe = useGame.subscribe((state) => {
        if (!state.prompt) {
          unsubscribe();
          this.promptCancel = undefined;
          resolve();
        }
      });
      this.promptCancel = () => {
        unsubscribe();
        resolve();
      };
    });
  }

  private async winScreen(amount: number, bet: number) {
    const config = this.skin.winScreens;
    const tier = [...(config?.tiers ?? [])]
      .sort((a, b) => a.threshold - b.threshold)
      .filter((t) => amount / bet >= t.threshold)
      .at(-1);
    if (!tier || amount / bet < (config?.minMultiplier ?? 0)) return;
    const tierArt = this.winArtwork(tier, tier.image);
    if (!tierArt) return;
    const layer = document.createElement('div');
    layer.className = 'ww-win-screen';
    const opacity = Math.max(0, Math.min(1, config?.backdropOpacity ?? 0));
    layer.style.backgroundColor = `rgb(20 42 33 / ${opacity})`;
    const announcement = document.createElement('div');
    announcement.className = 'ww-win-announcement';
    const amountRow = document.createElement('div');
    amountRow.className = 'ww-win-amount';
    const box =
      tier.amountBox === null
        ? undefined
        : this.winArtwork(tier.amountBox ?? config?.defaultAmountBox);
    if (box) {
      amountRow.style.width = `${box.width}px`;
      amountRow.append(box);
    }
    const value = document.createElement('span');
    value.textContent = `$${amount.toFixed(2)}`;
    amountRow.append(value);
    announcement.append(tierArt, amountRow);
    layer.append(announcement);
    this.winOverlay.append(layer);
    try {
      if (box) value.style.scale = String(Math.min(1, (box.width * 0.84) / value.offsetWidth));
      const { offsetWidth: width, offsetHeight: height } = announcement;
      const duration = config?.duration;
      const animated = typeof duration === 'number' && duration > 0 && duration <= 60_000;
      const motion = animated && !window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      this.audio.play(`win.${tier.id}`);
      await tween(
        animated ? duration : 1600,
        (progress) => {
          const { scale, alpha } = motion ? winAnnouncementPose(progress) : { scale: 1, alpha: 1 };
          const screen = this.app.screen;
          const fit = Math.min(1, (screen.width * 0.76) / width, (screen.height * 0.58) / height);
          announcement.style.scale = String(fit * scale);
          layer.style.opacity = String(alpha);
        },
        () => !this.disposed,
      );
    } finally {
      layer.remove();
    }
  }

  private winArtwork(cfg: Parameters<typeof spriteTexture>[0], fallback?: string) {
    const sprite = spriteTexture(cfg, this.skin, this.textures);
    const texture = sprite ?? (fallback ? this.textures.get(fallback) : undefined);
    const image = sprite ? this.artwork(cfg) : fallback && assetUrl(this.skinName, fallback);
    if (!image || !texture) return undefined;
    const art = new Image(texture.orig.width, texture.orig.height);
    art.alt = '';
    art.src = image;
    return art;
  }

  sound(event: 'controls.click' | 'controls.hover') {
    this.audio.play(event);
  }

  artwork(cfg: Parameters<typeof spriteTexture>[0]): string | undefined {
    if (cfg?.asset) {
      const image = this.skin.assets?.images?.[cfg.asset] ?? cfg.asset;
      if (this.textures.has(image)) return assetUrl(this.skinName, image);
    }
    const key = JSON.stringify(cfg);
    const cached = this.artworkCache.get(key);
    if (cached) return cached;
    const texture = spriteTexture(cfg, this.skin, this.textures);
    if (!texture) return undefined;
    const sprite = new Sprite(texture);
    const canvas = this.app.renderer.extract.canvas({ target: sprite });
    sprite.destroy();
    const url = (canvas as HTMLCanvasElement).toDataURL('image/png');
    this.artworkCache.set(key, url);
    return url;
  }

  destroy() {
    this.disposed = true;
    this.winOverlay.replaceChildren();
    this.animator.destroy();
    this.grid.destroy();
    this.audio.destroy();
    this.unsubscribe();
    this.promptCancel?.();
    this.app.destroy(true, { children: true, texture: false, textureSource: false });
  }
}
