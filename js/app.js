// Punkt wejścia aplikacji LadePlan.
import { detectLang, setLang, initLangSwitcher } from './i18n.js';
import { addRoute, startRouter } from './ui/router.js';
import { showTrailerEditor } from './ui/trailer-editor.js';
import { showOrderForm } from './ui/order-form.js';
import { showOrderList } from './ui/order-list.js';
import { showImport } from './ui/import-dialog.js';

async function showOrder() {
  await Promise.all([
    showOrderForm(document.getElementById('order-form')),
    showImport(document.getElementById('order-import')),
    showOrderList(document.getElementById('order-list')),
  ]);
}

async function main() {
  initLangSwitcher();
  await setLang(detectLang());
  addRoute('start');
  addRoute('zlecenie', { onEnter: () => showOrder().catch((err) => console.error(err)) });
  addRoute('lawety', { onEnter: () => showTrailerEditor(document.getElementById('trailer-editor')) });
  startRouter();
  document.documentElement.classList.remove('i18n-loading');
}

main().catch((err) => {
  console.error(err);
  document.documentElement.classList.remove('i18n-loading');
});
