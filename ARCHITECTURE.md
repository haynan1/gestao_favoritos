# Arquitetura

## Visão geral

```
            ┌─────────────────────────────── navegador ───────────────────────────────┐
            │                                                                          │
 usuário ──►│  app.html (popup  ou  painel lateral)        background.js (service worker)│
            │   ui/  ── views, tema, teclado                 AutoNumberer               │
            │     │                                              │                     │
            │     ▼                                              ▼                     │
            │   platform/  ── bookmarks · settings · autonumber (lado-efeito, injetável)│
            │     │                                              │                     │
            │     ▼                                              ▼                     │
            │   core/  ── numbering · search · tree · duplicates (funções puras)        │
            │                                                                          │
            │   chrome.bookmarks   chrome.storage.sync   chrome.storage.session        │
            └──────────────────────────────────────────────────────────────────────────┘
```

Três camadas, dependência só para baixo:

| Camada         | Pasta             | Regra                                                                                                                                                                                                                  |
| -------------- | ----------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **core**       | `src/core/`       | Lógica pura. Zero `chrome.*`, zero DOM. 100% testável em Node.                                                                                                                                                         |
| **platform**   | `src/platform/`   | Único lugar que fala com APIs do navegador. A API de favoritos é **injetada** (`BookmarksApi`), então escrita, desfazer e auto-numeração são testados contra uma implementação em memória (`tests/fake-bookmarks.ts`). |
| **ui**         | `src/ui/`         | Interface. Uma `Store` com a árvore atual; cada aba é uma função `render(ctx, container)`.                                                                                                                             |
| **background** | `src/background/` | Só registra listeners e delega para `platform/autonumber`.                                                                                                                                                             |

## Stack e por quê

| Escolha                                                                                     | Por quê                                                                                                                                                                                                                                                                                 |
| ------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Manifest V3**                                                                             | Único formato aceito pela Chrome Web Store e Edge Add-ons. Service worker em vez de página de fundo persistente: zero memória quando ocioso.                                                                                                                                            |
| **TypeScript estrito** (`strict`, `noUncheckedIndexedAccess`, `exactOptionalPropertyTypes`) | A extensão escreve nos favoritos do usuário; erro de tipo aqui é dado corrompido.                                                                                                                                                                                                       |
| **Sem framework de UI**                                                                     | A interface tem quatro telas e listas simples. React/Preact adicionariam peso e dependências de terceiros dentro de uma extensão com permissão de escrita nos favoritos. DOM direto com um helper `h()` de 40 linhas resulta em 32 KB de JS no total e popup que abre instantaneamente. |
| **Vite**                                                                                    | Build multi-entrada (UI + service worker) com nomes de saída fixos que o manifest referencia. Sem plugin de extensão: o manifest é estático em `public/`, sem mágica.                                                                                                                   |
| **Vitest**                                                                                  | Mesma pipeline de transformação do Vite, roda os testes em ~0,5 s.                                                                                                                                                                                                                      |
| **Biome**                                                                                   | Lint + formatação em uma única ferramenta nativa, substitui ESLint + Prettier (dezenas de pacotes) por um.                                                                                                                                                                              |
| **Ícones SVG inline**                                                                       | Um único conjunto de traço consistente; nada de fonte de ícones nem requisições externas. Ícone da extensão gerado por script sem dependências (`scripts/generate-icons.mjs`).                                                                                                          |

**Por que não há Docker:** não existe servidor. O produto é um pacote estático carregado pelo navegador; não há processo, porta, banco ou segredo a conteinerizar. A reprodutibilidade vem do `package-lock.json` + `npm ci` e da CI.

**Por que não há `.env`:** a extensão não tem segredos nem configuração por ambiente.

## Decisões importantes

### Numeração idempotente

`planNumbering` retorna só o que muda, e aplicar o resultado de novo produz um plano vazio. É isso que impede a numeração automática de entrar em loop: o service worker renomeia → o navegador emite `onChanged` → o worker recalcula → plano vazio → para.

### Prefixo detectado com cuidado

O regex de prefixo exige separador depois dos dígitos (`01 - `, `1-`, `003. `, `12) `). Nomes como `3 Cliques`, `21st.dev` ou `4 A.M Coding` não são mutilados. Coberto por testes.

### Itens só com ícone

Favoritos sem nome (o padrão de "ícone na barra") são preservados e **não consomem número** por padrão.

### Busca

Índice pré-normalizado (sem acentos, minúsculo) construído uma vez por mudança na árvore. A normalização preserva o comprimento caractere a caractere, então os trechos encontrados destacam o título original sem tabela de mapeamento. Pontuação: título (início > início de palavra > meio) > domínio > URL > caminho. Todos os termos precisam casar (E lógico). Resultados limitados a 80 por render.

### Desfazer

Toda operação em massa grava um diário reversível em `chrome.storage.session`. Renomeações só são revertidas se o título ainda for o que a extensão deixou (não sobrescreve edições manuais feitas depois). Remoções capturam todas as posições **antes** de remover, para recriar cada item no lugar original.

## Segurança

| Ameaça                                       | Mitigação                                                                                                                                                                                            |
| -------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| XSS via título/URL de favorito               | Nenhum `innerHTML`: todo texto entra como nó de texto (`src/ui/dom.ts`). Regra de lint `noDangerouslySetInnerHtml` como erro.                                                                        |
| Código remoto                                | CSP `script-src 'self'; object-src 'none'; base-uri 'none'`. Nenhum script externo, nenhuma fonte externa, nenhum `fetch`.                                                                           |
| Permissões excessivas                        | Apenas `bookmarks`, `storage`, `favicon`, `sidePanel`. Sem `tabs`, sem `host_permissions`, sem `<all_urls>`.                                                                                         |
| Dados persistidos corrompidos ou adulterados | `parseSettings` e `parseOperation` validam campo a campo tudo que vem do storage antes de usar.                                                                                                      |
| Abrir `javascript:`/`data:`                  | Bloqueado em `openUrl`; o usuário é avisado.                                                                                                                                                         |
| Perda de dados                               | Remoção só na aba Duplicados, sempre com diálogo de confirmação + desfazer. Pastas nunca são removidas. Falhas individuais em lote não abortam nem deixam estado parcial silencioso: são reportadas. |
| Cadeia de suprimentos                        | Zero dependências de runtime. Só ferramentas de build (Vite, Vitest, Biome, TypeScript). `npm audit --audit-level=high` na CI; Dependabot semanal.                                                   |

## Custo

Zero. Sem backend, sem API externa, sem chamadas de rede. Custo de execução: ~32 KB de JS carregado ao abrir o popup; o service worker só acorda em eventos de favoritos e dorme em seguida.

## Estrutura

```
public/manifest.json        manifest MV3 (estático)
public/icons/               ícones PNG gerados
app.html                    shell da interface (popup e painel lateral)
src/core/                   numbering · search · tree · duplicates · types
src/platform/               bookmarks (API + desfazer) · settings · autonumber
src/background/index.ts     service worker
src/ui/                     main · store · theme · row · dom · icons · actions · feedback
src/ui/views/               search · browse · numbering · duplicates · settings
tests/                      testes + favoritos em memória
scripts/                    geração de ícones e empacotamento
```

## Limites conhecidos

- O desfazer guarda só a **última** operação e dura até o navegador fechar.
- Favoritos restaurados pelo desfazer de uma remoção recebem um novo ID e data de criação (limitação da API `chrome.bookmarks`).
- Firefox não é suportado: o painel lateral e a API `_favicon` são exclusivos do Chromium.
