import { describe, it, expect } from 'vitest';
import { placeBoard, placeStage, controlStyle } from './layout';
import { resolveSkin, validateSkin } from '@wagerweave/frontend-runtime/skin/loader';
import tropical from '../skins/tropical-treats/skin.json';
import frosted from '../skins/frosted-feast/skin.json';
import harvest from '../skins/harvest-haven/skin.json';
import blossom from '../skins/blossom-bounty/skin.json';

describe.each([
  ['tropical-treats', tropical],
  ['frosted-feast', frosted],
  ['harvest-haven', harvest],
  ['blossom-bounty', blossom],
] as const)('%s layout', (_name, manifest) => {
  it('keeps the board within common desktop and mobile viewports', () => {
    const skin: unknown = manifest;
    validateSkin(skin);
    for (const [width, height] of [
      [1440, 900],
      [1024, 768],
      [390, 844],
      [390, 667],
      [844, 390],
    ]) {
      const resolved = resolveSkin(skin, width, height);
      const board = placeBoard(resolved, width, height);
      const stage = placeStage(resolved, width, height);
      expect(stage.x).toBeGreaterThanOrEqual(0);
      expect(stage.y).toBeGreaterThanOrEqual(0);
      expect(stage.x + resolved.canvas.width * stage.scale).toBeLessThanOrEqual(width);
      expect(stage.y + resolved.canvas.height * stage.scale).toBeLessThanOrEqual(
        height - (resolved.canvas.width < 760 ? 76 : 0),
      );
      expect(board.x).toBeGreaterThanOrEqual(0);
      expect(board.x + board.width).toBeLessThanOrEqual(width);
      expect(board.y).toBeGreaterThanOrEqual(0);
      expect(board.y + board.height).toBeLessThan(height);
    }
  });

  it('keeps the panel frames clear of the board and dock in every layout', () => {
    const skin: unknown = manifest;
    validateSkin(skin);
    for (const [width, height] of [
      [1440, 900],
      [390, 844],
      [844, 390],
    ]) {
      const resolved = resolveSkin(skin, width, height);
      const board = placeBoard(resolved, resolved.canvas.width, resolved.canvas.height, {
        x: 0,
        y: 0,
        scale: 1,
      });
      const panels = resolved.layout.ui!.sidePanels!;
      const dock = resolved.layout.ui!.dock!;
      const dockTop = resolved.canvas.height - dock.bottom! - dock.height! / 2;
      for (const panel of [panels.featureBuy!, panels.doubleChance!]) {
        const left = board.x + panel.offsetX!;
        const top = board.y + panel.offsetY!;
        expect(left).toBeGreaterThanOrEqual(0);
        expect(top + panel.height!).toBeLessThan(dockTop);
        expect(left + panel.width! <= board.x || top >= board.y + board.height).toBe(true);
      }
    }
  });

  it('uses consistent center-based anchors for DOM controls', () => {
    expect(controlStyle({ anchor: 'bottomRight', right: 100, bottom: 50 }, {}).transform).toBe(
      'translate(50%, 50%) translate(0px, 0px)',
    );
    expect(controlStyle({ anchor: 'bottomLeft', left: 30, bottom: 50 }, {}).transform).toBe(
      'translate(-50%, 50%) translate(0px, 0px)',
    );
  });

  it('keeps the centered cell grid clear of the narrower board frame', () => {
    const skin: unknown = manifest;
    validateSkin(skin);
    for (const [width, height] of [
      [1440, 900],
      [390, 844],
      [844, 390],
    ]) {
      const board = resolveSkin(skin, width, height).layout.board!;
      const cells = board.cells!;
      const gridWidth = skin.grid.cols * cells.size! + (skin.grid.cols - 1) * cells.gapX!;
      const gridHeight = skin.grid.rows * cells.size! + (skin.grid.rows - 1) * cells.gapY!;
      expect(cells.offsetX!).toBeGreaterThanOrEqual(board.width! * 0.04);
      expect(cells.offsetY!).toBeGreaterThanOrEqual(board.height! * 0.07);
      expect(cells.offsetX! + gridWidth).toBeLessThanOrEqual(board.width! * 0.96);
      expect(cells.offsetY! + gridHeight).toBeLessThanOrEqual(board.height! * 0.93);
      expect(cells.offsetX! + gridWidth / 2).toBeCloseTo(board.width! / 2);
      expect(cells.offsetY! + gridHeight / 2).toBeCloseTo(board.height! / 2);
    }
  });
});
