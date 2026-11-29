// Punkt wejścia aplikacji LadePlan.
import { detectLang, setLang, initLangSwitcher } from './i18n.js';

async function main() {
  initLangSwitcher();
  await setLang(detectLang());
  document.documentElement.classList.remove('i18n-loading');
}

main().catch((err) => {
  console.error(err);
  document.documentElement.classList.remove('i18n-loading');
});
