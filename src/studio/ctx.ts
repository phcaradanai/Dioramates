import type { Store } from './store.ts';
import type { Viewport } from './viewport.ts';

/** What a workspace panel gets from the Studio shell. */
export interface StudioCtx {
  store: Store;
  vp: Viewport;
  /** register a cleanup that runs when the workspace closes */
  own(dispose: () => void): void;
  /** run every frame while the workspace is open */
  frame(fn: (dt: number) => void): void;
  /** run on store events while the workspace is open */
  watch(fn: Parameters<Store['on']>[0]): void;
  /** re-render the whole active workspace */
  rerender(): void;
  go(workspace: string): void;
  /** show an image beside (or over) the viewport for comparison; null closes it */
  compare(src: string | null, title?: string): void;
}

export interface Workspace {
  id: string;
  label: string;
  icon: string;
  hint: string;
  wide?: boolean;
  render(ctx: StudioCtx): HTMLElement;
}
