/** The sheet is 1536x456. Cells count from the top left, row by row. */
export const SHEET = { cols: 8, rows: 3, cellW: 192, cellH: 152 };

export type Frame = readonly [cell: number, ms: number];
export type CharacterMode = 'idle' | 'run' | 'break';

const SPIN: Frame[] = [0, 1, 2, 3, 4, 5, 6, 7].map((cell) => [cell, 60]);

/** What it does by itself on each screen. Running is slow on purpose. */
export const SEQ: Record<CharacterMode, Frame[]> = {
  idle: [[0, 2600], [8, 150], [0, 1800], ...SPIN, ...SPIN, [0, 900]],
  run: [[14, 5200], [15, 170], [14, 7400], [16, 1800], [14, 3600], [15, 170]],
  break: [[19, 900], [20, 520], [21, 900], [22, 420], [23, 520], [21, 700]],
};

export const HOP: Frame[] = [[9, 110], [10, 240], [9, 110], [11, 420]];

/** A glance toward the button that was pressed. Never disappointed. */
export const LOOK: Record<'DRIFT' | 'DISTRACT', Frame[]> = {
  DRIFT: [[17, 1100]],
  DISTRACT: [[16, 1100]],
};

/** Percentages for background-position. */
export function cellPosition(cell: number): { x: number; y: number } {
  const col = cell % SHEET.cols;
  const row = Math.floor(cell / SHEET.cols);
  return { x: (col / (SHEET.cols - 1)) * 100, y: (row / (SHEET.rows - 1)) * 100 };
}
