import { describe, expect, it } from 'vitest';
import {
  DEFAULT_NUMBERING,
  formatTitle,
  hasNumber,
  padWidth,
  planNumbering,
  planNumberingDeep,
  planStrip,
  stripNumber,
} from '../src/core/numbering';
import type { BookmarkNode, NumberingOptions } from '../src/core/types';

const node = (id: string, title: string, isFolder = false): BookmarkNode =>
  isFolder ? { id, title, children: [] } : { id, title, url: `https://x/${id}` };
const opts = (patch: Partial<NumberingOptions> = {}): NumberingOptions => ({ ...DEFAULT_NUMBERING, ...patch });

describe('stripNumber', () => {
  it.each([
    ['01 - Canva', 'Canva'],
    ['1-Identify', 'Identify'],
    ['003. Notion', 'Notion'],
    ['12) Figma', 'Figma'],
    ['07 — Pexels', 'Pexels'],
    ['  4 _ Trello', 'Trello'],
  ])('remove o prefixo de %j', (input, expected) => {
    expect(stripNumber(input)).toBe(expected);
  });

  it.each(['3 Cliques', '21st.dev', '4 A.M Coding Session', '2024 Planejamento', 'Canva'])(
    'preserva nomes que começam com número mas não são numeração: %j',
    (input) => {
      expect(stripNumber(input)).toBe(input);
      expect(hasNumber(input)).toBe(false);
    },
  );

  it('não deixa o título vazio quando ele é só o número', () => {
    expect(stripNumber('01 - ')).toBe('01 -');
  });
});

describe('padWidth', () => {
  it('usa no mínimo 2 dígitos', () => expect(padWidth({ pad: 'auto', start: 0 }, 5)).toBe(2));
  it('cresce para 3 dígitos com 101+ itens a partir de 0', () => {
    expect(padWidth({ pad: 'auto', start: 0 }, 100)).toBe(2);
    expect(padWidth({ pad: 'auto', start: 0 }, 101)).toBe(3);
  });
  it('respeita largura fixa', () => expect(padWidth({ pad: 3, start: 0 }, 5)).toBe(3));
});

describe('formatTitle', () => {
  it('monta "00 - Nome" e aplica caixa alta com acentos', () => {
    expect(formatTitle(0, 'Formulários', 2, opts())).toBe('00 - Formulários');
    expect(formatTitle(7, 'Formulários', 2, opts({ uppercase: true }))).toBe('07 - FORMULÁRIOS');
  });
});

describe('planNumbering', () => {
  const kids = [node('a', 'Canva'), node('b', '05 - Notion'), node('c', 'Trello')];

  it('numera a partir de 00 seguindo a ordem da pasta', () => {
    expect(planNumbering(kids, opts()).map((c) => c.after)).toEqual(['00 - Canva', '01 - Notion', '02 - Trello']);
  });

  it('é idempotente: aplicar o resultado de novo não gera mudanças', () => {
    const once = planNumbering(kids, opts());
    const applied = kids.map((k) => ({ ...k, title: once.find((c) => c.id === k.id)?.after ?? k.title }));
    expect(planNumbering(applied, opts())).toEqual([]);
  });

  it('retorna apenas o que muda', () => {
    const changes = planNumbering([node('a', '00 - Canva'), node('b', 'Notion')], opts());
    expect(changes).toEqual([{ id: 'b', before: 'Notion', after: '01 - Notion' }]);
  });

  it('respeita o início configurado', () => {
    expect(planNumbering(kids, opts({ start: 1 }))[0]?.after).toBe('01 - Canva');
  });

  it('pula itens só com ícone sem consumir número', () => {
    const plan = planNumbering([node('a', ''), node('b', 'Gmail'), node('c', '  '), node('d', 'Drive')], opts());
    expect(plan.map((c) => [c.id, c.after])).toEqual([
      ['b', '00 - Gmail'],
      ['d', '01 - Drive'],
    ]);
  });

  it('pode deixar pastas sem número', () => {
    const plan = planNumbering([node('f', 'Estudos', true), node('a', 'Canva')], opts({ includeFolders: false }));
    expect(plan).toEqual([{ id: 'a', before: 'Canva', after: '00 - Canva' }]);
  });

  it('renumera quando a ordem muda', () => {
    const plan = planNumbering([node('b', '01 - Notion'), node('a', '00 - Canva')], opts());
    expect(plan.map((c) => c.after)).toEqual(['00 - Notion', '01 - Canva']);
  });
});

describe('planStrip', () => {
  it('remove a numeração só de quem tem', () => {
    const plan = planStrip([node('a', '00 - Canva'), node('b', 'Notion')], opts());
    expect(plan).toEqual([{ id: 'a', before: '00 - Canva', after: 'Canva' }]);
  });
});

describe('planNumberingDeep', () => {
  it('numera a pasta e todas as subpastas', () => {
    const tree: BookmarkNode = {
      id: 'root',
      title: 'Raiz',
      children: [{ id: 'f1', title: 'IA', children: [node('x', 'ChatGPT'), node('y', 'Claude')] }, node('z', 'Gmail')],
    };
    const after = Object.fromEntries(planNumberingDeep(tree, opts()).map((c) => [c.id, c.after]));
    expect(after).toEqual({ f1: '00 - IA', z: '01 - Gmail', x: '00 - ChatGPT', y: '01 - Claude' });
  });
});
