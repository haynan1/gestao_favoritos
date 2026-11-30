import { formatPath } from '../../core/tree';
import { type OpenTarget, type ThemePreference, withoutWatched } from '../../platform/settings';
import type { Ctx } from '../context';
import { h } from '../dom';
import { type IconName, icon } from '../icons';

function segmented<T extends string>(
  label: string,
  options: readonly { value: T; label: string; icon?: IconName }[],
  current: T,
  onPick: (v: T) => void,
): HTMLElement {
  const group = h('div', { class: 'seg', role: 'radiogroup', 'aria-label': label });
  for (const o of options) {
    group.append(
      h(
        'button',
        {
          type: 'button',
          role: 'radio',
          'aria-checked': String(o.value === current),
          onclick: () => onPick(o.value),
        },
        o.icon ? icon(o.icon, 14) : null,
        o.label,
      ),
    );
  }
  return h('div', { class: 'field' }, h('span', { class: 'label' }, label), group);
}

/** Configurações em um diálogo modal. Re-renderiza a si mesmo a cada alteração. */
export function openSettings(ctx: Ctx): void {
  const dialog = document.getElementById('dialog') as HTMLDialogElement | null;
  if (!dialog) return;

  const render = (): void => {
    const s = ctx.store.settings;
    const set = (fn: Parameters<typeof ctx.store.updateSettings>[0]): void => {
      void ctx.store.updateSettings(fn).then(render);
    };

    const autoSwitch = h('input', { id: 'st-auto', type: 'checkbox', class: 'switch', role: 'switch' });
    autoSwitch.checked = s.autoNumber.enabled;
    autoSwitch.addEventListener('change', () =>
      set((x) => ({ ...x, autoNumber: { ...x.autoNumber, enabled: autoSwitch.checked } })),
    );

    const watched = s.autoNumber.folders.map((f) => ({ f, entry: ctx.store.snapshot.byId.get(f.id) }));

    dialog.replaceChildren(
      h(
        'div',
        { class: 'sheet-head' },
        h('h2', { id: 'dialog-title' }, 'Configurações'),
        h(
          'button',
          { class: 'icon-btn', type: 'button', 'aria-label': 'Fechar', onclick: () => dialog.close() },
          icon('close', 16),
        ),
      ),
      h(
        'div',
        { class: 'sheet-body' },
        segmented<ThemePreference>(
          'Aparência',
          [
            { value: 'system', label: 'Sistema', icon: 'monitor' },
            { value: 'light', label: 'Claro', icon: 'sun' },
            { value: 'dark', label: 'Escuro', icon: 'moon' },
          ],
          s.theme,
          (v) => set((x) => ({ ...x, theme: v })),
        ),
        segmented<OpenTarget>(
          'Ao abrir um favorito',
          [
            { value: 'current', label: 'Mesma aba' },
            { value: 'new', label: 'Nova aba' },
          ],
          s.openIn,
          (v) => set((x) => ({ ...x, openIn: v })),
        ),
        h(
          'label',
          { class: 'toggle', for: 'st-auto' },
          h(
            'span',
            null,
            'Numeração automática',
            h('span', { class: 'hint' }, 'Liga ou desliga para todas as pastas abaixo'),
          ),
          autoSwitch,
        ),
        h('div', { class: 'section-label' }, 'Pastas mantidas numeradas'),
        watched.length === 0
          ? h('p', null, 'Nenhuma. Ative "Manter numerada automaticamente" na aba Numerar.')
          : h(
              'ul',
              { class: 'watched' },
              ...watched.map(({ f, entry }) =>
                h(
                  'li',
                  null,
                  icon('folder', 14),
                  h(
                    'span',
                    { class: 'name', title: entry ? formatPath([...entry.path, entry.title]) : f.id },
                    entry ? entry.title : 'Pasta removida',
                  ),
                  f.recursive ? h('span', { class: 'badge neutral' }, '+ subpastas') : null,
                  h(
                    'button',
                    {
                      class: 'icon-btn',
                      type: 'button',
                      'aria-label': `Parar de numerar ${entry?.title ?? 'pasta'}`,
                      onclick: () => set((x) => withoutWatched(x, f.id)),
                    },
                    icon('close', 14),
                  ),
                ),
              ),
            ),
        h('div', { class: 'section-label' }, 'Atalhos'),
        h(
          'ul',
          { class: 'watched' },
          h(
            'li',
            null,
            h('span', { class: 'name' }, 'Abrir o Marcador'),
            h('kbd', null, 'Alt'),
            h('kbd', null, 'Shift'),
            h('kbd', null, 'B'),
          ),
          h(
            'li',
            null,
            h('span', { class: 'name' }, 'Abrir no painel lateral'),
            h('kbd', null, 'Alt'),
            h('kbd', null, 'Shift'),
            h('kbd', null, 'M'),
          ),
          h('li', null, h('span', { class: 'name' }, 'Focar a busca'), h('kbd', null, '/')),
          h('li', null, h('span', { class: 'name' }, 'Trocar de aba'), h('kbd', null, 'Alt'), h('kbd', null, '1–4')),
        ),
        h(
          'div',
          { class: 'actions' },
          h(
            'button',
            {
              class: 'btn',
              type: 'button',
              onclick: () =>
                void chrome.tabs.create({
                  url: `${navigator.userAgent.includes('Edg/') ? 'edge' : 'chrome'}://extensions/shortcuts`,
                }),
            },
            'Personalizar atalhos',
          ),
        ),
      ),
    );
  };

  render();
  if (!dialog.open) dialog.showModal();
}
