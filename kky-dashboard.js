(function () {
  'use strict';

  const TABLES = window.KKYConfig?.TABLES || {
    contracts: 'sozlesmeli_isler',
    personnel: 'personnel',
    applications: 'applications',
    projects: 'projects',
    integrations: 'integrations',
    tasks: 'tasks',
    meetings: 'meetings',
    activityLogs: 'activity_logs'
  };

  let refreshTimer = null;
  let isRefreshing = false;

  function getClient() {
    return window.KKYDb?.getClient?.() || window.supabaseClient || null;
  }

  function escapeHtml(value) {
    const div = document.createElement('div');
    div.textContent = value == null ? '' : String(value);
    return div.innerHTML;
  }

  function setText(id, value) {
    const el = document.getElementById(id);
    if (el) el.textContent = String(value);
  }

  function getModuleCounts() {
    if (window.KKYModules?.getCounts) {
      return window.KKYModules.getCounts();
    }
    return {
      applications: 0,
      projects: 0,
      integrations: 0,
      tasks: 0,
      meetings: 0
    };
  }

  function getContractsSummary() {
    const list = window.KKYContracts?.getContracts?.() || [];
    const active = list.filter((item) => !item.completed).length;
    const completed = list.filter((item) => item.completed).length;
    const totalPayments = list.reduce((sum, item) => {
      const payments = Array.isArray(item.payments) ? item.payments : [];
      return sum + payments.reduce((pSum, p) => pSum + (Number(p.amount) || 0), 0);
    }, 0);

    return {
      total: list.length,
      active,
      completed,
      totalPayments
    };
  }

  async function renderAuditFeed() {
    const feedEl = document.getElementById('dashboardAuditFeed');
    if (!feedEl || !window.KKYAudit?.fetchRecentLogs) return;

    const { data, error } = await window.KKYAudit.fetchRecentLogs(10);
    if (error) return;

    if (!data || data.length === 0) {
      feedEl.innerHTML =
        '<div class="text-xs text-slate-400 py-3">Henüz işlem kaydı bulunmuyor.</div>';
      return;
    }

    feedEl.innerHTML = data
      .map((row) => {
        const actor = row.actor_name || 'Sistem';
        const timeText = row.created_at
          ? new Date(row.created_at).toLocaleString('tr-TR')
          : '';
        return `
          <div class="flex items-start justify-between gap-3 py-2.5 border-b border-slate-100 last:border-b-0 text-xs">
            <div class="min-w-0">
              <p class="font-semibold text-slate-800 truncate">${escapeHtml(row.action || 'İşlem')}</p>
              <p class="text-slate-500 truncate">${escapeHtml(row.description || row.module || '')}</p>
              <p class="text-[11px] text-slate-400 mt-0.5">${escapeHtml(actor)}</p>
            </div>
            <span class="text-[11px] text-slate-400 whitespace-nowrap">${escapeHtml(timeText)}</span>
          </div>
        `;
      })
      .join('');
  }

  function renderModuleCards() {
    const counts = getModuleCounts();
    const contracts = getContractsSummary();
    const personnelCount = window.KKYPersonnel?.getAll?.().length || 0;

    setText('dashContractsCount', contracts.total);
    setText('dashActiveContractsCount', contracts.active);
    setText('dashCompletedContractsCount', contracts.completed);
    setText('dashPersonnelCount', personnelCount);
    setText('dashApplicationsCount', counts.applications ?? 0);
    setText('dashProjectsCount', counts.projects ?? 0);
    setText('dashIntegrationsCount', counts.integrations ?? 0);
    setText('dashTasksCount', counts.tasks ?? 0);
    setText('dashMeetingsCount', counts.meetings ?? 0);
  }

  function bindCardNavigation() {
    document.querySelectorAll('[data-dashboard-nav]').forEach((el) => {
      if (el.dataset.kkyNavBound === '1') return;
      el.dataset.kkyNavBound = '1';

      el.addEventListener('click', () => {
        const targetView = el.dataset.dashboardNav;
        if (!targetView) return;

        if (targetView === 'overview' && window.KKYModulesUI?.showOverview) {
          window.KKYModulesUI.showOverview();
          return;
        }
        if (window.KKYRouter?.navigate) {
          window.KKYRouter.navigate(targetView);
        } else {
          window.KKYBus?.emit('nav:navigate', { view: targetView });
        }
      });
    });
  }

  async function refreshDashboard(payload = {}) {
    if (isRefreshing) return;
    isRefreshing = true;

    try {
      renderModuleCards();
      bindCardNavigation();

      if (payload.module !== 'contracts' && window.KKYModules?.loadAll && getClient()) {
        await window.KKYModules.loadAll();
        renderModuleCards();
      }

      await renderAuditFeed();
    } catch (err) {
      console.warn('[KKYDashboard] Yenileme hatası:', err);
    } finally {
      isRefreshing = false;
    }
  }

  function scheduleRefresh(payload = {}) {
    clearTimeout(refreshTimer);
    refreshTimer = setTimeout(() => {
      refreshDashboard(payload);
    }, 120);
  }

  function bindBusEvents() {
    if (!window.KKYBus) return;

    window.KKYBus.on('auth:ready', () => scheduleRefresh({ source: 'auth' }));
    window.KKYBus.on('data:loaded', (payload) => scheduleRefresh(payload || {}));
    window.KKYBus.on('data:changed', (payload) => scheduleRefresh(payload || {}));
    window.KKYBus.on('audit:logged', () => scheduleRefresh({ source: 'audit' }));
  }

  function init() {
    bindBusEvents();
    bindCardNavigation();
    refreshDashboard({ source: 'init' });
  }

  window.KKYDashboard = Object.freeze({
    init,
    refresh: refreshDashboard,
    tables: TABLES
  });

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init, { once: true });
  } else {
    init();
  }
})();
