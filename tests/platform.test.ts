import { describe, expect, it } from 'vitest';
import { DEFAULT_NUMBERING, planNumbering } from '../src/core/numbering';
import { AutoNumberer, isWatched } from '../src/platform/autonumber';
import { applyRenames, removeBookmarks, undo } from '../src/platform/bookmarks';
import { DEFAULT_SETTINGS, parseSettings, type Settings, withoutWatched, withWatched } from '../src/platform/settings';
import { bm, FakeBookmarks, folder } from './fake-bookmarks';

const make = () =>
  new FakeBookmarks([
    folder(
      'Barra de favoritos',
      bm('WhatsApp'),
      folder('IA', bm('ChatGPT'), bm('Claude'), folder('GPTs', bm('Genesis'))),
    ),
    folder('Outros favoritos'),
  ]);

describe('applyRenames + undo', () => {
  it('aplica, desfaz e não sobrescreve o que o usuário mudou depois', async () => {
    const api = make();
    const ia = api.byTitle('IA');
    const changes = planNumbering(await api.getChildren(ia.id), DEFAULT_NUMBERING);
    const res = await applyRenames(api, changes);
    expect(res).toEqual({ applied: 3, failed: [] });
    expect(api.titles(ia.id)).toEqual(['00 - ChatGPT', '01 - Claude', '02 - GPTs']);

    await api.update(api.byTitle('01 - Claude').id, { title: 'Claude (editado)' });
    const restored = await undo(api, { kind: 'rename', label: 't', changes });
    expect(restored).toBe(2);
    expect(api.titles(ia.id)).toEqual(['ChatGPT', 'Claude (editado)', 'GPTs']);
  });

  it('continua o lote quando um item falha', async () => {
    const api = make();
    const bar = api.byTitle('Barra de favoritos');
    const res = await applyRenames(api, [
      { id: bar.id, before: bar.title, after: 'x' }, // raiz: o navegador recusa
      { id: api.byTitle('WhatsApp').id, before: 'WhatsApp', after: '00 - WhatsApp' },
    ]);
    expect(res.applied).toBe(1);
    expect(res.failed).toHaveLength(1);
  });
});

describe('removeBookmarks + undo', () => {
  it('remove só favoritos e restaura nas posições originais', async () => {
    const api = make();
    const ia = api.byTitle('IA');
    const removed = await removeBookmarks(api, [
      api.byTitle('ChatGPT').id,
      api.byTitle('GPTs').id,
      api.byTitle('Claude').id,
    ]);
    expect(removed.map((r) => r.title)).toEqual(['ChatGPT', 'Claude']); // a pasta GPTs foi ignorada
    expect(api.titles(ia.id)).toEqual(['GPTs']);
    await undo(api, { kind: 'remove', label: 't', removed });
    expect(api.titles(ia.id)).toEqual(['ChatGPT', 'Claude', 'GPTs']);
  });
});

describe('AutoNumberer', () => {
  const settingsWith = (patch: (s: Settings) => Settings) => async () => patch(DEFAULT_SETTINGS);

  it('renumera pasta observada e para no segundo ciclo (idempotente)', async () => {
    const api = make();
    const ia = api.byTitle('IA');
    const auto = new AutoNumberer(
      api,
      settingsWith((s) => withWatched(s, { id: ia.id, recursive: false })),
      0,
    );
    auto.touch(ia.id);
    expect(await auto.flush()).toBe(3);
    expect(api.titles(ia.id)).toEqual(['00 - ChatGPT', '01 - Claude', '02 - GPTs']);
    auto.touch(ia.id);
    expect(await auto.flush()).toBe(0);
  });

  it('observação recursiva cobre subpastas; não recursiva não', async () => {
    const api = make();
    const ia = api.byTitle('IA');
    const gpts = api.byTitle('GPTs');
    expect(await isWatched(api, gpts.id, [{ id: ia.id, recursive: true }])).toBe(true);
    expect(await isWatched(api, gpts.id, [{ id: ia.id, recursive: false }])).toBe(false);
  });

  it('não faz nada com a numeração automática desligada', async () => {
    const api = make();
    const ia = api.byTitle('IA');
    const auto = new AutoNumberer(
      api,
      settingsWith((s) => ({
        ...withWatched(s, { id: ia.id, recursive: false }),
        autoNumber: { enabled: false, folders: [{ id: ia.id, recursive: false }] },
      })),
      0,
    );
    auto.touch(ia.id);
    expect(await auto.flush()).toBe(0);
    expect(api.updates).toEqual([]);
  });

  it('ignora pastas não observadas e pastas apagadas', async () => {
    const api = make();
    const auto = new AutoNumberer(
      api,
      settingsWith((s) => withWatched(s, { id: 'nao-existe', recursive: true })),
      0,
    );
    auto.touch(api.byTitle('IA').id);
    auto.touch('nao-existe');
    expect(await auto.flush()).toBe(0);
  });
});

describe('parseSettings', () => {
  it('cai nos padrões com lixo', () => {
    expect(parseSettings(undefined)).toEqual(DEFAULT_SETTINGS);
    expect(parseSettings('x')).toEqual(DEFAULT_SETTINGS);
  });

  it('descarta valores inválidos campo a campo', () => {
    const s = parseSettings({
      schema: 2,
      theme: 'neon',
      openIn: 'new',
      numbering: { start: -5, pad: 9, separator: '<script>', uppercase: 'sim', includeFolders: false },
      autoNumber: { enabled: true, folders: [{ id: '5', recursive: true }, { id: 7 }, null] },
    });
    expect(s.theme).toBe('system');
    expect(s.openIn).toBe('new');
    expect(s.numbering).toEqual({ ...DEFAULT_SETTINGS.numbering, includeFolders: false });
    expect(s.autoNumber.folders).toEqual([{ id: '5', recursive: true }]);
  });

  it('abre em nova aba por padrão e reinicia a escolha salva antes da v2', () => {
    expect(DEFAULT_SETTINGS.openIn).toBe('new');
    expect(parseSettings({ openIn: 'current' }).openIn).toBe('new');
    expect(parseSettings({ schema: 2, openIn: 'current' }).openIn).toBe('current');
  });

  it('adiciona e remove pastas observadas sem duplicar', () => {
    let s = withWatched(DEFAULT_SETTINGS, { id: '9', recursive: false });
    s = withWatched(s, { id: '9', recursive: true });
    expect(s.autoNumber.folders).toEqual([{ id: '9', recursive: true }]);
    expect(withoutWatched(s, '9').autoNumber.folders).toEqual([]);
  });
});

describe('parseOperation', () => {
  it('aceita operações bem formadas e filtra itens inválidos', async () => {
    const { parseOperation } = await import('../src/platform/bookmarks');
    expect(
      parseOperation({ kind: 'rename', label: 'x', changes: [{ id: '1', before: 'a', after: 'b' }, { id: 2 }] }),
    ).toEqual({
      kind: 'rename',
      label: 'x',
      changes: [{ id: '1', before: 'a', after: 'b' }],
    });
    expect(
      parseOperation({ kind: 'remove', label: 'x', removed: [{ parentId: '1', index: 'a', title: 't', url: 'u' }] }),
    ).toEqual({
      kind: 'remove',
      label: 'x',
      removed: [],
    });
    expect(parseOperation({ kind: 'drop-table', label: 'x' })).toBeUndefined();
    expect(parseOperation(null)).toBeUndefined();
  });
});
