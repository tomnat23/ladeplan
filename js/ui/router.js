// Prosty routing przez hash: #/ (start), #/zlecenie, #/wynik, #/lawety, #/ustawienia.
const routes = new Map();

export function addRoute(name, { onEnter } = {}) {
  routes.set(name, { onEnter });
}

function currentRoute() {
  const name = (location.hash.replace(/^#\/?/, '') || 'start').split('/')[0];
  return routes.has(name) ? name : 'start';
}

function render() {
  const name = currentRoute();
  document.querySelectorAll('[data-route]').forEach((el) => {
    el.hidden = el.dataset.route !== name;
  });
  document.querySelectorAll('[data-nav]').forEach((a) => {
    if (a.dataset.nav === name) a.setAttribute('aria-current', 'page');
    else a.removeAttribute('aria-current');
  });
  routes.get(name)?.onEnter?.();
}

export function startRouter() {
  window.addEventListener('hashchange', render);
  render();
}
