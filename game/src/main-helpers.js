// Shared helpers used by both the game loop and the screenshot staging: fog of war
// revealing and the day and night light curve.

import { WORLD } from './config.js';
import { clamp } from './random.js';
import { MAP_GRID } from './render.js';

/** Mark map cells within radius of a world point as explored. */
export function revealExplored(G, x, y, radius) {
  const cellW = WORLD.width / MAP_GRID.cols;
  const cellH = WORLD.height / MAP_GRID.rows;
  const minCol = Math.max(0, Math.floor((x - radius) / cellW));
  const maxCol = Math.min(MAP_GRID.cols - 1, Math.floor((x + radius) / cellW));
  const minRow = Math.max(0, Math.floor((y - radius) / cellH));
  const maxRow = Math.min(MAP_GRID.rows - 1, Math.floor((y + radius) / cellH));
  for (let row = minRow; row <= maxRow; row += 1) {
    for (let col = minCol; col <= maxCol; col += 1) {
      const cx = (col + 0.5) * cellW, cy = (row + 0.5) * cellH;
      if (Math.hypot(cx - x, cy - y) < radius) G.explored[row * MAP_GRID.cols + col] = 1;
    }
  }
}

/**
 * Light curve for timeOfDay in [0,1): sunrise 0.25, noon 0.5, sunset 0.75, midnight 0.
 * Returns darkness 0..1 and the orange sunset glow strength.
 */
export function lightCurve(timeOfDay) {
  const sunHeight = Math.sin((timeOfDay - 0.25) * Math.PI * 2);
  const darkness = clamp(0.58 - sunHeight * 0.78, 0, 1);
  const nearHorizon = clamp(1 - Math.abs(sunHeight) * 2.4, 0, 1);
  const evening = timeOfDay > 0.58 && timeOfDay < 0.9;
  const morning = timeOfDay > 0.12 && timeOfDay < 0.4;
  const sunset = (evening || morning) ? nearHorizon : 0;
  return { darkness, sunset };
}
