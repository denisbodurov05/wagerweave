import { AnimatedSprite, Container, Sprite, Texture } from 'pixi.js';
import type { CharacterConfig, CharacterTrigger } from '@wagerweave/frontend-runtime/skin';

export class Character {
  readonly container = new Container();
  private sprite?: Sprite;
  private current?: string;
  constructor(
    private config: CharacterConfig | undefined,
    private textures: Map<string, Texture>,
  ) {
    const texture = config?.image ? textures.get(config.image) : undefined;
    if (texture) {
      this.sprite = new Sprite(texture);
      this.sprite.anchor.set(0.5);
      this.container.addChild(this.sprite);
    }
    this.trigger('always');
  }
  trigger(event: CharacterTrigger) {
    const animation = Object.entries(this.config?.animations ?? {}).find(
      ([, a]) => a.trigger === event,
    );
    const atlas = this.config?.spritesheet;
    if (!animation || !atlas || this.current === animation[0]) return;
    const [name, options] = animation;
    const names =
      options.frameNames ?? Array.from({ length: options.frames }, (_, i) => `${name}_${i}.png`);
    const frames = names.map((frame) => this.textures.get(`${atlas}#${frame}`));
    if (!frames.length || frames.some((frame) => !frame) || options.fps <= 0) return;
    if (this.sprite) {
      this.container.removeChild(this.sprite);
      this.sprite.destroy();
    }
    const sprite = new AnimatedSprite(frames as Texture[]);
    sprite.anchor.set(0.5);
    sprite.animationSpeed = options.fps / 60;
    sprite.loop = event === 'always';
    sprite.onComplete = () => {
      this.current = undefined;
      this.trigger('always');
    };
    this.container.addChild(sprite);
    this.sprite = sprite;
    this.current = name;
    sprite.play();
  }
  resize(width: number, height: number) {
    const anchor = this.config?.anchor ?? 'right';
    const x = /left/i.test(anchor) ? 0 : /right/i.test(anchor) ? width : width / 2;
    const y = /top/i.test(anchor) ? 0 : /bottom/i.test(anchor) ? height : height / 2;
    this.container.position.set(x + (this.config?.offsetX ?? 0), y + (this.config?.offsetY ?? 0));
  }
}
