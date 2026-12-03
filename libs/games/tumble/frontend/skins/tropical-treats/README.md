# Tropical Treats

This is the default skin. It can also be selected explicitly with `?skin=tropical-treats`.

- `assets/background.png`: the active tropical background. The daytime cove matches the softly painted style of the other seasonal backgrounds; generation references and the exact prompt are recorded in [background-prompt.md](background-prompt.md).
- `assets/ui/`: the cleaned SVG logo, panel frames, controls, and toggle states from `output/design/tropical-ui-v1/svg/`. `board-bamboo.svg` narrows the original board by 7%, retaining its height, rim thickness, and the grid's column pitch. Matte grain and growth-node details are vector paths clipped to the exact rim contours.
- `atlases/standard_symbols.png` and `.json`: the native TexturePacker export from `output/design/tropical-symbols-v1/spritesheet/`. Frame names `1.png`–`10.png` retain the game IDs; the coconut uses the original larger-hole artwork.
- `skin.json`: asset references, cell placement, and interface layout. `canvas` defines the shared design space for the Pixi board and DOM controls. The compact and short-landscape overrides keep their own proportions and control positions.

Interface SVGs are referenced directly by the DOM. The PNG atlas supplies all ten illustrated symbols. Labels, prices, wager, credit, and win values remain live text.

`control-dock-slim.svg` reduces the dock height by 15% while preserving its width and rim thickness. Dock dividers are placed from the manifest as percentages of its width. The feature panel's gold top edge aligns with the board; its decorative coconut extends above that edge.

The bamboo frame retains the original `#F8A202` gold base. Compact layouts use `panel-mobile.svg` for the two taller feature cards and `stats-mobile.svg` for the taller stats container. Volume, settings, and info buttons are anchored to the viewport's bottom-left corner with 44px touch targets and safe-area padding.

Mobile feature cards fit within the board's width. Spin and autoplay share a center line, with the bet buttons beside spin. Shorter viewports reserve space below the scaled game for the fixed utility row.

Symbol PNGs retain 512 × 512 canvases with individual artwork extents from `output/design/tropical-symbols-v1/sizing.json`. Extra transparent padding balances their visible sizes against the unchanged pineapple. The falling-symbol mask follows the inset grid so animations stay clear of the board frame.
