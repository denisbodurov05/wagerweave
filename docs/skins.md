# Skin Configuration

The runtime skins live in `libs/games/tumble/frontend/skins/tropical-treats`, `libs/games/tumble/frontend/skins/frosted-feast`, `libs/games/tumble/frontend/skins/harvest-haven`, and `libs/games/tumble/frontend/skins/blossom-bounty`. Open `/?skin=tropical-treats`, `/?skin=frosted-feast`, `/?skin=harvest-haven`, or `/?skin=blossom-bounty` to select one; Tropical Treats is the default. Each manifest's `meta.name` matches its folder, and `meta.title` supplies the browser title. The shared TypeScript schema is `libs/frontend-runtime/skin/types.ts`. The development server serves these source assets; a release build copies only referenced files, including atlas image dependencies, into `dist/apps/client/skins`.

`theme.font` supplies the interface font and text color. Optional `theme.ui.surface`, `border`, `accent`, and `onAccent` colors theme live DOM controls, dialogs and dividers. Match highlights and multiplier labels use the same palette. Omitted UI colors retain the original Tropical Treats defaults.

## Layout Conventions

- `layout.board` owns board dimensions, anchor offsets, and cell geometry. The board scales to available viewport space. Its current default anchor is centered.
- `layout.logo` positions its center relative to the unscaled board center, plus `offsetX` / `offsetY`; scale is independent.
- `layout.ui.sidePanels.x` / `y` position the group relative to the board's top-left. Panel offsets are local to that group. Panels sit left of the board by default and move together with it. Compact layouts place them below the board rather than overlapping it.
- `layout.ui.controls` contains `spin`, `betIncrease`, `betDecrease`, `autoplay`, `rules`, `sound`, and `settings`. Controls use **center-based anchors consistently**, including HTML controls. `bottomRight` uses `right` / `bottom`; `bottomLeft` uses `left` / `bottom`. Each supports local offsets and explicit dimensions.
- `readouts.credit` and `readouts.bet` each contain `label` and `value` placements. `textStyles.readout` holds their separate styles.
- `winMessage` is positioned relative to the board, with separate `label` and `value` placement and style. The value format supports `{value}` and `{amount}`. Its text is fitted to the existing board sign.

`textStyles.tumbleWinPopup` controls transient win amount styling. Scatter artwork uses the configured symbol scale, currently 1.16. Matching symbols grow by 15%, then shrink and fade with a subtle halo. Cascades accelerate into a short damped landing settle.

## Assets

The registry separates named images and atlases. Sprite-capable UI elements accept `asset`, or `atlas` plus `frame`. References resolve through the registry or direct relative paths. DOM controls reference SVG artwork directly; atlas-frame artwork is extracted through Pixi so TexturePacker trimming and rotation are honored. Missing configured files fail visibly rather than silently rendering the wrong atlas. Empty registry entries mean intentionally unassigned artwork.

All four skins use their own `atlases/standard_symbols.json` and matching PNG, with ten padded 512px frames named `1.png`–`10.png`. Frosted Feast includes the revised whole mandarin and snow-globe scatter. Harvest Haven uses maple-bark frames with a vector-traced bark texture, deep mulberry faces, and a harvest-basket scatter. Blossom Bounty uses jade faces, cherrywood rims, pink blossom ornaments and a bouquet scatter. Only referenced runtime PNGs are retained in the skin folders; authoring sources and TexturePacker projects remain in the workspace's `output/design` folders. Multiplier symbols display their actual numeric values. No emoji fallback is used.

Win tiers use artwork, not configurable text labels. A tier may override `amountBox`; otherwise it inherits `winScreens.defaultAmountBox`. Setting `amountBox: null` disables that box for a tier. Tiers without artwork do not fabricate placeholder headings.

Feature confirmation and feature entry/exit prompts are wired to `modals`. They accept sprite frames and translated title/body keys. Feature buy requires confirmation. Native HTML dialogs provide focus trapping and Escape handling. No placeholder settings toggles pretend to control unavailable features.

## Responsive Overrides

Responsive entries are partial patches. Matching checks `minWidth`, `maxWidth`, `minHeight`, and `maxHeight`. All matching entries merge in ascending `priority`; higher priority wins. Equal priorities retain declaration order. Objects merge recursively and arrays replace. The source config is not mutated.

Viewport transforms and HTML controls update immediately without replacing the canvas. Asset/geometry changes are applied at the next idle boundary so a resize cannot reset an in-progress round. The currently rendered terminal grid and displayed winnings survive that presentation update. Sound-only and style changes follow the same safe boundary.

## Audio and Translations

`sounds` supports `spin`, `match`, `explosion`, `multiplierMatch`, `multiplierExplosion`, `freeSpinsIntro`, `freeSpinsOutro`, `controls.hover`, `controls.click`, and `win.<tierId>`. A sound is a relative URL or `{ src, volume, loop }`. Empty entries are silent. Muting is functional; browser autoplay restrictions are respected.

HUD labels and feature prompts resolve translation keys through `setTranslations`. The host can supply CRM translations before mounting. Full dynamic locale switching, currency localization, and translation coverage for every settings/rules sentence remain future integration work; no CRM connection is implied.
