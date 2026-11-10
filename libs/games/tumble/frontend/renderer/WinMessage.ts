import { Container, Text, TextStyle } from 'pixi.js';
import type { SkinManifest, TextStyleDef } from '@wagerweave/frontend-runtime/skin';
import { t } from '@wagerweave/frontend-runtime/i18n';

function style(config: TextStyleDef | undefined, fill: string) {
  return new TextStyle({
    fontFamily: config?.fontFamily ?? 'Arial',
    fontSize: config?.fontSize ?? 19,
    fontWeight: 'bold',
    fill: config?.fill ?? fill,
    stroke: { color: config?.stroke ?? '#5c2100', width: config?.strokeWidth ?? 3 },
  });
}

export class WinMessage {
  readonly container = new Container();
  private label: Text;
  private value: Text;
  private format: string;
  private skin: SkinManifest;
  constructor(skin: SkinManifest) {
    this.skin = skin;
    const cfg = skin.layout.ui?.winMessage;
    const board = skin.layout.board;
    this.container.position.set(
      cfg?.x ?? (board?.width ?? 550) / 2 + (cfg?.offsetX ?? 0),
      cfg?.y ?? (board?.height ?? 440) - 14 + (cfg?.offsetY ?? 0),
    );
    this.label = new Text({
      text: t(cfg?.label?.textKey ?? 'hud.win', {}, cfg?.label?.text ?? 'WIN:'),
      style: style(skin.textStyles?.winMessage?.label, '#ffc334'),
    });
    this.value = new Text({
      text: '0.00$',
      style: style(skin.textStyles?.winMessage?.value, '#fff4c6'),
    });
    this.format = cfg?.value?.format ?? '{value}$';
    this.label.anchor.set(0, 0.5);
    this.value.anchor.set(0, 0.5);
    this.container.addChild(this.label, this.value);
    this.update(0);
  }
  update(amount: number) {
    this.value.text = this.format
      .replace('{value}', amount.toFixed(2))
      .replace('{amount}', amount.toFixed(2));
    const total = this.label.width + 8 + this.value.width;
    const fit = Math.min(1, 158 / total);
    const label = this.skin.layout.ui?.winMessage?.label;
    const value = this.skin.layout.ui?.winMessage?.value;
    this.label.x = (label?.x ?? -total / 2) + (label?.offsetX ?? 0);
    this.label.y = (label?.y ?? 0) + (label?.offsetY ?? 0);
    this.value.x = (value?.x ?? -total / 2 + this.label.width + 8) + (value?.offsetX ?? 0);
    this.value.y = (value?.y ?? 0) + (value?.offsetY ?? 0);
    this.container.scale.set(fit);
  }
}
