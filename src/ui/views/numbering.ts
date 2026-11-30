import { planNumbering, planNumberingDeep, planStrip } from '../../core/numbering';
import { findNode, formatPath } from '../../core/tree';
import type { NumberingOptions, PadMode, RenameChange } from '../../core/types';
import { applyRenames, lastOperation, type Operation, rememberOperation, undo } from '../../platform/bookmarks';
import { SEPARATOR_CHOICES, withoutWatched, withWatched } from '../../platform/settings';
import { BOOKMARK_BAR_ID, type Ctx } from '../context';
import { h } from '../dom';
import { confirmDialog, toast } from '../feedback';
import { icon } from '../icons';

const PREVIEW_LIMIT = 150;

/** Preferências desta tela que não vão para as configurações salvas. */
const local = { deep: false };

function switchField(
  id: string,
  label: string,
  hint: string,
  checked: boolean,
  onChange: (v: boolean) => void,
): HTMLElement {
  const input = h('input', { id, type: 'checkbox', class: 'switch', role: 'switch' });
  input.checked = checked;
  input.addEventListener('change', () => onChange(input.checked));
  return h('label', { class: 'toggle', for: id }, h('span', null, label, h('span', { class: 'hint' }, hint)), input);
}

function folderPicker(ctx: Ctx, selectedId: string): HTMLSelectElement {
  const select = h('select', { id: 'nb-folder', 'aria-describedby': 'nb-folder-path' });
  for (const f of ctx.store.snapshot.folders) {
    const depth = f.path.length;
    const opt = h('option', { value: f.id }, `${'   '.repeat(depth)}${f.title.trim() || '(sem nome)'}`);
    if (f.id === selectedId) opt.selected = true;
    select.append(opt);
  }
  select.addEventListener('change', () => ctx.go('number', { folderId: select.value }));
  return select;
}

function diffList(changes: readonly RenameChange[]): HTMLElement {
  const shown = changes.slice(0, PREVIEW_LIMIT);
  return h(
    'div',
    null,
    h(
      'ul',
      { class: 'diff', 'aria-label': 'Pré-visualização das alterações' },
      ...shown.map((c) =>
        h(
          'li',
          null,
          h('span', { class: 'before', title: c.before }, c.before || '(sem nome)'),
          h('span', { class: 'arrow', 'aria-label': 'vira' }, icon('chevronRight', 14)),
          h('span', { class: 'after', title: c.after }, c.after),
        ),
      ),
    ),
    changes.length > PREVIEW_LIMIT
      ? h('div', { class: 'section-label' }, `+ ${changes.length - PREVIEW_LIMIT} alterações não exibidas`)
      : null,
  );
}

async function runOperation(ctx: Ctx, label: string, changes: readonly RenameChange[]): Promise<void> {
  const { applied, failed } = await applyRenames(ctx.store.api, changes);
  const ok = changes.filter((c) => !failed.some((f) => f.id === c.id));
  const op: Operation = { kind: 'rename', label, changes: ok };
  await rememberOperation(op);
  if (failed.length > 0) {
    toast(`${applied} renomeados, ${failed.length} falharam (pastas do sistema não podem ser renomeadas).`, {
      kind: 'err',
    });
  } else {
    toast(`${applied} ${applied === 1 ? 'item renomeado' : 'itens renomeados'}`, {
      kind: 'ok',
      action: {
        label: 'Desfazer',
        run: async () => {
          const n = await undo(ctx.store.api, op);
          toast(`${n} ${n === 1 ? 'nome restaurado' : 'nomes restaurados'}`, { kind: 'ok' });
        },
      },
    });
  }
}

export async function renderNumbering(ctx: Ctx, root: HTMLElement): Promise<void> {
  const { snapshot, settings } = ctx.store;
  const folderId = snapshot.byId.get(ctx.nav.numberId)?.kind === 'folder' ? ctx.nav.numberId : BOOKMARK_BAR_ID;
  const folder = snapshot.byId.get(folderId);
  const node = findNode(snapshot.roots, folderId);
  if (!folder || !node) return;

  const opts = settings.numbering;
  const watched = settings.autoNumber.folders.find((f) => f.id === folderId);
  const saveOpts = (patch: Partial<NumberingOptions>): void =>
    void ctx.store.updateSettings((s) => ({ ...s, numbering: { ...s.numbering, ...patch } }));

  const numberPlan = local.deep ? planNumberingDeep(node, opts, 'number') : planNumbering(node.children ?? [], opts);
  const stripPlan = local.deep ? planNumberingDeep(node, opts, 'strip') : planStrip(node.children ?? [], opts);

  // ---------- Opções ----------
  const start = h('input', { id: 'nb-start', type: 'number', min: 0, max: 999, step: 1, inputmode: 'numeric' });
  start.value = String(opts.start);
  start.addEventListener('change', () => {
    const n = Number.parseInt(start.value, 10);
    if (Number.isInteger(n) && n >= 0 && n <= 999) saveOpts({ start: n });
    else start.value = String(opts.start);
  });

  const pad = h('select', { id: 'nb-pad' });
  for (const [value, label] of [
    ['auto', 'Automático'],
    ['2', '2 dígitos'],
    ['3', '3 dígitos'],
    ['4', '4 dígitos'],
  ] as const) {
    const o = h('option', { value }, label);
    if (String(opts.pad) === value) o.selected = true;
    pad.append(o);
  }
  pad.addEventListener('change', () =>
    saveOpts({ pad: (pad.value === 'auto' ? 'auto' : Number(pad.value)) as PadMode }),
  );

  const sep = h('select', { id: 'nb-sep' });
  for (const s of SEPARATOR_CHOICES) {
    const o = h('option', { value: s }, `00${s}Nome`);
    if (opts.separator === s) o.selected = true;
    sep.append(o);
  }
  sep.addEventListener('change', () => saveOpts({ separator: sep.value }));

  const toggleAuto = async (on: boolean): Promise<void> => {
    await ctx.store.updateSettings((s) =>
      on ? withWatched(s, { id: folderId, recursive: local.deep }) : withoutWatched(s, folderId),
    );
    toast(on ? 'Esta pasta será mantida numerada automaticamente' : 'Numeração automática desligada para esta pasta', {
      kind: 'ok',
    });
  };

  const applyBtn = h(
    'button',
    {
      class: 'btn btn-primary',
      type: 'button',
      disabled: numberPlan.length === 0,
      onclick: async () => {
        applyBtn.disabled = true;
        await runOperation(ctx, `Numerar ${folder.title}`, numberPlan);
      },
    },
    icon('hash', 15),
    numberPlan.length === 0 ? 'Já está numerada' : `Aplicar numeração · ${numberPlan.length}`,
  );

  const stripBtn = h(
    'button',
    {
      class: 'btn',
      type: 'button',
      disabled: stripPlan.length === 0,
      onclick: async () => {
        const ok = await confirmDialog({
          title: 'Remover numeração?',
          body: `${stripPlan.length} ${stripPlan.length === 1 ? 'nome perde' : 'nomes perdem'} o prefixo numérico. Você pode desfazer logo em seguida.`,
          confirmLabel: 'Remover',
          danger: true,
        });
        if (ok) await runOperation(ctx, `Remover numeração de ${folder.title}`, stripPlan);
      },
    },
    'Remover numeração',
  );

  const last = await lastOperation();
  const undoBtn =
    last?.kind === 'rename'
      ? h(
          'button',
          {
            class: 'btn btn-ghost',
            type: 'button',
            title: last.label,
            onclick: async () => {
              const n = await undo(ctx.store.api, last);
              toast(`${n} ${n === 1 ? 'nome restaurado' : 'nomes restaurados'}`, { kind: 'ok' });
            },
          },
          icon('undo', 15),
          'Desfazer última',
        )
      : null;

  root.replaceChildren(
    h(
      'section',
      { class: 'panel', 'aria-labelledby': 'nb-title' },
      h('h2', { id: 'nb-title' }, 'Numeração'),
      h(
        'p',
        { class: 'lede' },
        'Prefixa cada item com a posição na pasta: 00 - Nome, 01 - Nome… A ordem segue a da própria pasta.',
      ),
      h(
        'div',
        { class: 'field' },
        h('label', { for: 'nb-folder' }, 'Pasta'),
        folderPicker(ctx, folderId),
        h('span', { id: 'nb-folder-path', class: 'row-sub' }, formatPath([...folder.path, folder.title])),
      ),
      h(
        'div',
        { class: 'field-row' },
        h('div', { class: 'field' }, h('label', { for: 'nb-start' }, 'Começar em'), start),
        h('div', { class: 'field' }, h('label', { for: 'nb-pad' }, 'Dígitos'), pad),
        h('div', { class: 'field' }, h('label', { for: 'nb-sep' }, 'Formato'), sep),
      ),
      switchField('nb-deep', 'Incluir subpastas', 'Numera também o conteúdo de cada subpasta', local.deep, (v) => {
        local.deep = v;
        ctx.rerender();
      }),
      switchField(
        'nb-folders',
        'Numerar pastas',
        'Pastas recebem número junto com os favoritos',
        opts.includeFolders,
        (v) => saveOpts({ includeFolders: v }),
      ),
      switchField('nb-upper', 'Caixa alta', 'Converte os nomes para MAIÚSCULAS', opts.uppercase, (v) =>
        saveOpts({ uppercase: v }),
      ),
      switchField(
        'nb-untitled',
        'Preservar itens só com ícone',
        'Favoritos sem nome ficam sem número',
        opts.skipUntitled,
        (v) => saveOpts({ skipUntitled: v }),
      ),
      switchField(
        'nb-auto',
        'Manter numerada automaticamente',
        settings.autoNumber.enabled
          ? 'Renumera sozinha ao adicionar, mover ou apagar itens'
          : 'Desativado globalmente nas configurações',
        watched !== undefined,
        (v) => void toggleAuto(v),
      ),
      h('div', { class: 'actions' }, applyBtn, stripBtn, h('span', { class: 'spacer' }), undoBtn),
    ),
    h(
      'div',
      { class: 'section-label' },
      h('span', null, 'Pré-visualização'),
      h('span', { class: numberPlan.length ? 'badge' : 'badge neutral' }, `${numberPlan.length} alterações`),
    ),
    numberPlan.length > 0
      ? diffList(numberPlan)
      : h('div', { class: 'empty' }, h('p', null, 'Tudo já está no padrão.')),
  );
}
