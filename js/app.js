// Punkt wejścia aplikacji LadePlan.
import { detectLang, setLang, initLangSwitcher } from './i18n.js';
import { addRoute, startRouter } from './ui/router.js';
import { showTrailerEditor } from './ui/trailer-editor.js';

async function main() {
  initLangSwitcher();
  await setLang(detectLang());
  addRoute('start');
  addRoute('lawety', { onEnter: () => showTrailerEditor(document.getElementById('trailer-editor')) });
  startRouter();
  document.documentElement.classList.remove('i18n-loading');
}

main().catch((err) => {
  console.error(err);
  document.documentElement.classList.remove('i18n-loading');
});
