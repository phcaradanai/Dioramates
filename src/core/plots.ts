/**
 * Completed-plot detection (pure). A plot is a `side`×`side` block of grid-adjacent placed tiles. Plots never
 * share a tile; detection is greedy in row-major order, which is deterministic and finds the optimal count
 * for aligned layouts. How plots are identified in real layouts is still a Human decision (R05), so this is
 * the trial rule, supplied to the progression contract as `completedPlots`.
 */
export interface PlotCell { readonly col: number; readonly row: number }
export interface PlotRect { readonly col: number; readonly row: number; readonly side: number }
export interface PlotReport {
  /** Disjoint completed plots (top-left corner + side). */
  readonly plots: readonly PlotRect[];
  /** Placed tiles that belong to a completed plot. */
  readonly tilesInPlots: number;
  /** The fullest window that is not already a plot (0..side²-1): how close the next plot is. */
  readonly nextBest: { readonly have: number; readonly need: number; readonly col: number; readonly row: number } | null;
}

const key = (col: number, row: number) => `${col},${row}`;

export function findPlots(cells: readonly PlotCell[], side: number): PlotReport {
  if (!Number.isInteger(side) || side < 1 || !cells.length) return { plots: [], tilesInPlots: 0, nextBest: null };
  const at = new Set(cells.map((c) => key(c.col, c.row)));
  const sorted = [...at].map((k) => k.split(',').map(Number) as [number, number]).sort((a, b) => a[1] - b[1] || a[0] - b[0]);
  const used = new Set<string>();
  const plots: PlotRect[] = [];
  const count = (c0: number, r0: number) => {
    let have = 0;
    for (let r = 0; r < side; r++) for (let c = 0; c < side; c++) if (at.has(key(c0 + c, r0 + r)) && !used.has(key(c0 + c, r0 + r))) have++;
    return have;
  };
  for (const [col, row] of sorted) {
    if (count(col, row) !== side * side) continue;
    plots.push({ col, row, side });
    for (let r = 0; r < side; r++) for (let c = 0; c < side; c++) used.add(key(col + c, row + r));
  }
  let nextBest: PlotReport['nextBest'] = null;
  const seen = new Set<string>();
  // Candidate windows: every window that touches a free placed tile (anchor offsets within side-1).
  for (const [col, row] of sorted) {
    if (used.has(key(col, row))) continue;
    for (let dr = 0; dr < side; dr++) for (let dc = 0; dc < side; dc++) {
      const c0 = col - dc, r0 = row - dr, k = key(c0, r0);
      if (seen.has(k)) continue;
      seen.add(k);
      const have = count(c0, r0);
      if (have < side * side && (!nextBest || have > nextBest.have)) nextBest = { have, need: side * side, col: c0, row: r0 };
    }
  }
  return { plots, tilesInPlots: plots.length * side * side, nextBest };
}
