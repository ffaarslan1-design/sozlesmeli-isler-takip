(function () {
  'use strict';

  const { VIEWS } = window.KKYConfig;
  const viewRegistry = new Map();
  let currentView = 'dashboard';

  function normalizeView(viewName) {
    const key = String(viewName || '').trim().toLowerCase();
    return VIEWS.includes(key) ? key : 'dashboard';
  }

  function register(viewName, config = {}) {
    const key = normalizeView(viewName);
    viewRegistry.set(key, {
      element: config.element || null,
      onEnter: typeof config.onEnter === 'function' ? config.onEnter : null,
      onLeave: typeof config.onLeave === 'function' ? config.onLeave : null
    });
  }

  function applyVisibility(activeKey) {
    viewRegistry.forEach((entry, key) => {
      if (!entry.element) return;
      const isActive = key === activeKey;
      entry.element.classList.toggle('hidden', !isActive);
      entry.element.setAttribute('aria-hidden', String(!isActive));
    });

    document.querySelectorAll('[data-view]').forEach((btn) => {
      const isActive = btn.dataset.view === activeKey;
      btn.classList.toggle('active', isActive);
      btn.setAttribute('aria-current', isActive ? 'page' : 'false');
    });
  }

  async function navigate(viewName, meta = {}) {
    const nextView = normalizeView(viewName);
    const prevView = currentView;

    if (prevView !== nextView && viewRegistry.has(prevView)) {
      const prevEntry = viewRegistry.get(prevView);
      try {
        await prevEntry.onLeave?.({ from: prevView, to: nextView, meta });
      } catch (err) {
        console.error(`[KKYRouter] onLeave hatası (${prevView}):`, err);
      }
    }

    currentView = nextView;
    applyVisibility(nextView);

    const nextEntry = viewRegistry.get(nextView);
    if (nextEntry?.onEnter) {
      try {
        await nextEntry.onEnter({ from: prevView, to: nextView, meta });
      } catch (err) {
        console.error(`[KKYRouter] onEnter hatası (${nextView}):`, err);
      }
    }

    window.scrollTo({ top: 0, behavior: 'smooth' });
    window.KKYBus?.emit('nav:changed', { from: prevView, to: nextView, meta });
    return nextView;
  }

  window.KKYBus?.on('nav:navigate', (payload) => {
    if (payload?.view) {
      navigate(payload.view, payload.meta || {});
    }
  });

  window.KKYRouter = Object.freeze({
    register,
    navigate,
    getCurrentView: () => currentView
  });
})();
