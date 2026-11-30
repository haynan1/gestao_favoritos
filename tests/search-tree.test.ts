import { describe, expect, it } from 'vitest';
import { findDuplicates, urlKey } from '../src/core/duplicates';
import { buildIndex, normalize, search, tokenize } from '../src/core/search';
import { findNode, flattenTree, formatPath, stats } from '../src/core/tree';
import type { BookmarkNode } from '../src/core/types';

const tree: BookmarkNode[] = [
  {
    id: '0',
    title: '',
    children: [
      {
        id: '1',
        parentId: '0',
        title: 'Barra de favoritos',
        children: [
          { id: '10', parentId: '1', title: 'WhatsApp', url: 'https://web.whatsapp.com/' },
          {
            id: '11',
            parentId: '1',
            title: '01 - E-COMMERCE',
            children: [
              { id: '20', parentId: '11', title: 'Shopify — Sarcenet', url: 'https://admin.shopify.com/store/x' },
              { id: '21', parentId: '11', title: 'Formulários', url: 'https://docs.google.com/forms/' },
              { id: '22', parentId: '11', title: 'Mercado Livre', url: 'https://www.mercadolivre.com.br/' },
            ],
          },
        ],
      },
      {
        id: '2',
        parentId: '0',
        title: 'Outros favoritos',
        children: [{ id: '30', parentId: '2', title: 'ML', url: 'https://mercadolivre.com.br#topo' }],
      },
    ],
  },
];

const entries = flattenTree(tree);

describe('flattenTree', () => {
  it('omite a raiz invisível e anota o caminho de cada item', () => {
    const shopify = entries.find((e) => e.id === '20');
    expect(shopify?.path).toEqual(['Barra de favoritos', '01 - E-COMMERCE']);
    expect(shopify?.pathIds).toEqual(['1', '11']);
    expect(entries.some((e) => e.id === '0')).toBe(false);
  });

  it('conta favoritos e pastas', () => {
    expect(stats(entries)).toEqual({ bookmarks: 5, folders: 3 });
  });

  it('acha nós pelo id', () => {
    expect(findNode(tree, '21')?.title).toBe('Formulários');
    expect(findNode(tree, 'x')).toBeUndefined();
  });

  it('formata o caminho legível', () => {
    expect(formatPath(['Barra de favoritos', '', 'IA'])).toBe('Barra de favoritos › (sem nome) › IA');
  });
});

describe('normalize', () => {
  it('ignora acentos e caixa sem mudar o comprimento', () => {
    const s = 'Formulários ÇÃO ß 😀';
    expect(normalize(s)).toHaveLength(s.length);
    expect(normalize('Formulários')).toBe('formularios');
  });
  it('separa termos', () => expect(tokenize('  Mercado   LIVRE ')).toEqual(['mercado', 'livre']));
});

describe('search', () => {
  const index = buildIndex(entries);

  it('encontra sem acento e destaca o trecho no título original', () => {
    const [hit] = search(index, 'formularios');
    expect(hit?.entry.id).toBe('21');
    expect(hit?.titleRanges).toEqual([[0, 11]]);
  });

  it('exige todos os termos (E lógico) em qualquer campo', () => {
    expect(search(index, 'shopify sarcenet').map((h) => h.entry.id)).toEqual(['20']);
    expect(search(index, 'shopify whatsapp')).toEqual([]);
  });

  it('acha pelo caminho da pasta', () => {
    const ids = search(index, 'e-commerce').map((h) => h.entry.id);
    expect(ids[0]).toBe('11'); // a própria pasta primeiro (título)
    expect(ids).toContain('22'); // e os itens dentro dela (caminho)
  });

  it('título vence domínio', () => {
    const ids = search(index, 'mercado').map((h) => h.entry.id);
    expect(ids[0]).toBe('22');
    expect(ids).toContain('30');
  });

  it('busca vazia não retorna nada', () => expect(search(index, '   ')).toEqual([]));
});

describe('duplicates', () => {
  it('normaliza âncora, barra final, www e caixa do host', () => {
    expect(urlKey('https://WWW.MercadoLivre.com.br/#topo')).toBe(urlKey('https://mercadolivre.com.br'));
    expect(urlKey('https://a.com/p?id=1')).not.toBe(urlKey('https://a.com/p?id=2'));
  });

  it('agrupa URLs repetidas', () => {
    const groups = findDuplicates(entries);
    expect(groups).toHaveLength(1);
    expect(groups[0]?.entries.map((e) => e.id)).toEqual(['22', '30']);
  });
});
