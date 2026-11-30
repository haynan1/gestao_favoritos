import { AutoNumberer } from '../platform/autonumber';
import { chromeBookmarks } from '../platform/bookmarks';
import { loadSettings } from '../platform/settings';

/*
 * Service worker: mantém numeradas as pastas observadas e abre o painel lateral pelo atalho.
 * Todos os listeners são registrados no nível superior e de forma síncrona — requisito do MV3
 * para que o navegador acorde o worker quando um evento chega.
 */

const api = chromeBookmarks();
const auto = new AutoNumberer(api, () => loadSettings());

chrome.bookmarks.onCreated.addListener((_id, node) => auto.touch(node.parentId));
chrome.bookmarks.onRemoved.addListener((_id, info) => auto.touch(info.parentId));
chrome.bookmarks.onMoved.addListener((_id, info) => {
  auto.touch(info.parentId);
  if (info.oldParentId !== info.parentId) auto.touch(info.oldParentId);
});
chrome.bookmarks.onChildrenReordered.addListener((id) => auto.touch(id));
chrome.bookmarks.onChanged.addListener((id) => {
  // Renomeação manual de um item: renumera a pasta dele para recolocar o prefixo.
  void api
    .get(id)
    .then(([node]) => auto.touch(node?.parentId))
    .catch(() => undefined);
});

chrome.commands.onCommand.addListener((command, tab) => {
  if (command !== 'open-side-panel' || tab?.windowId === undefined) return;
  void chrome.sidePanel.open({ windowId: tab.windowId });
});

chrome.runtime.onInstalled.addListener(() => {
  // O clique no ícone abre o popup; o painel lateral fica disponível pelo atalho e pelo menu do navegador.
  void chrome.sidePanel.setPanelBehavior({ openPanelOnActionClick: false });
});
