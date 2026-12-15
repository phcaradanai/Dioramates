import type { Workspace } from '../ctx.ts';
import { h, button, card } from '../ui.ts';
import { mountComposition } from '../../production/composition.ts';
import { mountAssetPreview } from '../../production/assetPreview.ts';
import { mountVfx } from '../../production/vfx.ts';

const labs = {
  composition: { title: 'Composition lab', mount: mountComposition },
  assets: { title: 'GLB comparison', mount: mountAssetPreview },
  effects: { title: 'Particle authoring', mount: mountVfx },
};

export const productionWorkspace: Workspace = {
  id: 'production', label: 'Production', icon: '◇', hint: 'Isolated composition, asset and particle fixtures',
  render(ctx) {
    const title = h('h2', { id: 'production-dialog-title' });
    const body = h('section');
    const dialog = h('dialog', { id: 'production-dialog', 'aria-labelledby': title.id,
      style: { width: 'min(960px, 95vw)', maxHeight: '92vh', borderRadius: '12px', color: 'inherit', background: 'var(--paper, #fff)', padding: '16px' } });
    dialog.append(h('header', { class: 'actions' }, title, button('Close fixture', () => dialog.close())), body);
    let release: (() => void) | undefined;
    function cleanup() {
      release?.(); release = undefined;
      body.replaceChildren();
    }
    dialog.addEventListener('close', cleanup);
    ctx.own(() => { cleanup(); dialog.remove(); });
    function open(key: keyof typeof labs) {
      const lab = labs[key];
      title.textContent = lab.title;
      dialog.showModal();
      try {
        release = lab.mount(body);
      } catch (error) {
        body.textContent = `${lab.title} failed: ${String(error)}`;
      }
    }
    return h('div', null,
      card('Local production fixtures', h('p', { class: 'muted small' }, 'These disposable scenes never edit the working diorama, save data or approvals.'),
        h('div', { class: 'actions' }, (Object.keys(labs) as (keyof typeof labs)[]).map((key) => button(labs[key].title, () => open(key))))), dialog);
  },
};
