import { h } from './dom';
import { icon } from './icons';

interface ToastOptions {
  readonly kind?: 'ok' | 'err' | 'info';
  readonly action?: { readonly label: string; readonly run: () => void | Promise<void> };
  readonly durationMs?: number;
}

export function toast(message: string, opts: ToastOptions = {}): void {
  const host = document.getElementById('toasts');
  if (!host) return;
  const kind = opts.kind ?? 'info';
  let timer: ReturnType<typeof setTimeout> | undefined;
  const dismiss = (): void => {
    if (timer !== undefined) clearTimeout(timer);
    el.classList.add('leaving');
    el.addEventListener('animationend', () => el.remove(), { once: true });
  };
  const el = h(
    'div',
    { class: 'toast' },
    kind === 'ok' ? h('span', { class: 'ok' }, icon('check', 16)) : null,
    kind === 'err' ? h('span', { class: 'err' }, icon('close', 16)) : null,
    h('span', { class: 'msg' }, message),
    opts.action
      ? h(
          'button',
          {
            class: 'btn btn-ghost',
            type: 'button',
            onclick: () => {
              dismiss();
              void opts.action?.run();
            },
          },
          icon('undo', 14),
          opts.action.label,
        )
      : null,
  );
  host.append(el);
  timer = setTimeout(dismiss, opts.durationMs ?? (opts.action ? 7000 : 3500));
}

interface ConfirmOptions {
  readonly title: string;
  readonly body: string | Node;
  readonly confirmLabel: string;
  readonly danger?: boolean;
}

/** Diálogo modal nativo (foco preso, Esc fecha). Resolve `true` só na confirmação explícita. */
export function confirmDialog(opts: ConfirmOptions): Promise<boolean> {
  const dialog = document.getElementById('dialog') as HTMLDialogElement | null;
  if (!dialog) return Promise.resolve(false);
  return new Promise((resolve) => {
    const finish = (value: boolean): void => {
      dialog.close();
      resolve(value);
    };
    dialog.replaceChildren(
      h('div', { class: 'sheet-head' }, h('h2', { id: 'dialog-title' }, opts.title)),
      h(
        'div',
        { class: 'sheet-body' },
        typeof opts.body === 'string' ? h('p', null, opts.body) : opts.body,
        h(
          'div',
          { class: 'actions' },
          h('span', { class: 'spacer' }),
          h('button', { class: 'btn', type: 'button', onclick: () => finish(false) }, 'Cancelar'),
          h(
            'button',
            {
              class: opts.danger ? 'btn btn-danger' : 'btn btn-primary',
              type: 'button',
              'data-autofocus': true,
              onclick: () => finish(true),
            },
            opts.confirmLabel,
          ),
        ),
      ),
    );
    dialog.addEventListener('cancel', () => resolve(false), { once: true });
    dialog.showModal();
    dialog.querySelector<HTMLButtonElement>('[data-autofocus]')?.focus();
  });
}
