# Marcador

Extensão para **Chrome** e **Edge** que coloca seus favoritos sob controle: busca instantânea, o caminho exato até cada item e numeração automática no padrão `00 - Nome`, `01 - Nome`, `02 - Nome`…

Tema escuro e claro com alternância em um clique. Sem servidor, sem rastreamento, sem rede: tudo roda no seu navegador.

## O que faz

| Aba            | Para quê                                                                                                                                                                                                                                                                                                                                      |
| -------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Buscar**     | Digite qualquer parte do nome, do site ou da pasta. Ignora acentos e maiúsculas, aceita vários termos (`shopify sarcenet`). Cada resultado mostra o domínio e a pasta onde está.                                                                                                                                                              |
| **Navegar**    | Percorra as pastas com o caminho clicável no topo (`Barra de favoritos › MASTER › 01 - ESSENCIAIS`). **Localizar** leva direto à pasta de um resultado e destaca o item.                                                                                                                                                                      |
| **Numerar**    | Escolha a pasta, veja a pré-visualização _antes → depois_ e aplique. Opções: começar em 0 ou 1, número de dígitos, formato do separador, caixa alta, incluir subpastas, numerar pastas e preservar itens só com ícone. **Manter numerada automaticamente** renumera sozinha quando você adiciona, move, renomeia ou apaga algo naquela pasta. |
| **Duplicados** | Agrupa endereços repetidos (ignora `#âncora`, `www.` e barra final), mostra onde está cada cópia e remove com confirmação.                                                                                                                                                                                                                    |

Toda alteração em massa pode ser **desfeita** pelo aviso que aparece na hora ou pelo botão _Desfazer última_.

### Atalhos

| Atalho                           | Ação                           |
| -------------------------------- | ------------------------------ |
| `Alt + Shift + B`                | Abrir o Marcador               |
| `Alt + Shift + M`                | Abrir no painel lateral        |
| `/`                              | Focar a busca                  |
| `↑` `↓` · `Enter`                | Navegar nos resultados · abrir |
| `Ctrl + Enter` ou clique do meio | Abrir em nova aba              |
| `Alt + 1…4`                      | Trocar de aba                  |
| `Esc`                            | Limpar a busca                 |

Os atalhos globais podem ser trocados em `chrome://extensions/shortcuts` (ou `edge://extensions/shortcuts`).

## Instalar (modo desenvolvedor)

Requisitos: Node.js 22 ou mais recente.

```bash
npm ci
npm run build
```

1. Abra `chrome://extensions` (ou `edge://extensions`).
2. Ative o **Modo do desenvolvedor**.
3. Clique em **Carregar sem compactação** e escolha a pasta `dist/`.

Para gerar o `.zip` de publicação na Chrome Web Store ou Edge Add-ons: `npm run package` (sai em `release/`).

## Desenvolvimento

| Comando                           | O que faz                                                           |
| --------------------------------- | ------------------------------------------------------------------- |
| `npm run dev`                     | Build contínuo em `dist/` (recarregue a extensão após cada mudança) |
| `npm test`                        | Testes (Vitest)                                                     |
| `npm run lint` / `npm run format` | Lint e formatação (Biome)                                           |
| `npm run typecheck`               | TypeScript em modo estrito                                          |
| `npm run check`                   | Tudo acima + build — o mesmo que a CI roda                          |
| `npm run icons`                   | Regenera os PNGs do ícone                                           |

A arquitetura e o porquê de cada escolha estão em [ARCHITECTURE.md](ARCHITECTURE.md).

## Privacidade

O Marcador não faz nenhuma requisição de rede. Os favoritos nunca saem do navegador. As preferências ficam em `chrome.storage.sync` (sincronizadas pela sua conta do navegador). O histórico de desfazer fica em `chrome.storage.session` e é apagado quando o navegador fecha.

## Licença

[MIT](LICENSE)
