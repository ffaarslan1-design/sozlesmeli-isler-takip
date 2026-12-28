(function () {
  'use strict';

  function esc(v) {
    const d = document.createElement('div');
    d.textContent = v == null ? '' : String(v);
    return d.innerHTML;
  }

  function parseDate(val) {
    if (!val) return null;
    const s = String(val).trim();
    const trMatch = s.match(/^(\d{2})[./](\d{2})[./](\d{4})$/);
    if (trMatch) {
      return new Date(Number(trMatch[3]), Number(trMatch[2]) - 1, Number(trMatch[1]));
    }
    const d = new Date(s);
    return isNaN(d.getTime()) ? null : d;
  }

  function formatDateTR(val) {
    const d = parseDate(val);
    return d ? d.toLocaleDateString('tr-TR') : (val || '-');
  }

  function remainingLabel(endDate) {
    const end = parseDate(endDate);
    if (!end) return { text: '-', cls: 'bg-slate-100 text-slate-600' };

    const now = new Date();
    const diffDays = Math.ceil((end.setHours(0, 0, 0, 0) - now.setHours(0, 0, 0, 0)) / 86400000);

    if (diffDays < 0) return { text: `${Math.abs(diffDays)} gün geçti`, cls: 'bg-rose-50 text-rose-700' };
    if (diffDays === 0) return { text: 'Bugün bitiyor', cls: 'bg-amber-50 text-amber-700' };
    if (diffDays <= 30) return { text: `${diffDays} gün kaldı`, cls: 'bg-amber-50 text-amber-700' };

    const months = Math.floor(diffDays / 30);
    const remDays = diffDays % 30;
    return {
      text: remDays > 0 ? `${months} ay ${remDays} gün` : `${months} ay`,
      cls: 'bg-emerald-50 text-emerald-700'
    };
  }

  function getContractsFromApi() {
    const api = window.KKYContracts;
    if (!api) return [];
    const candidates = [
      api.getAll?.(),
      api.getItems?.(),
      api.list,
      api.items,
      api.contracts,
      api.state?.contracts
    ];
    const found = candidates.find((v) => Array.isArray(v) && v.length > 0);
    return found || [];
  }

  function getContractsFromDom() {
    const rows = [...document.querySelectorAll('#contractsTableSection tbody tr')];
    return rows
      .map((tr) => {
        const tds = [...tr.querySelectorAll('td')].map((td) => td.textContent.trim());
        if (tds.length < 2) return null;
        const dates = tds.filter((t) => /\d{4}-\d{2}-\d{2}|\d{2}[./]\d{2}[./]\d{4}/.test(t));
        return {
          name: tds[0],
          end_date: dates[0] || null,
          last_progress_date: dates[dates.length - 1] || '-'
        };
      })
      .filter(Boolean);
  }

  function render() {
    const body = document.getElementById('overviewContractsBody');
    if (!body) return;

    let list = getContractsFromApi();
    if (!list.length) list = getContractsFromDom();

    if (!list.length) {
      body.innerHTML = '<tr><td colspan="3" class="py-6 text-center text-slate-400">Kayıtlı sözleşmeli iş bulunamadı.</td></tr>';
      return;
    }

    body.innerHTML = list
      .slice(0, 8)
      .map((c) => {
        const name = c.name || c.title || c.work_name || c.contract_name || '-';
        const endDate = c.end_date || c.expiry_date || c.finish_date || null;
        const lastProgressDate =
          c.last_progress_date ||
          c.last_payment_date ||
          c.last_hakedis_date ||
          c.updated_at ||
          null;

        const rem = remainingLabel(endDate);

        return `
          <tr class="hover:bg-slate-50">
            <td class="py-2.5 px-3 font-medium text-slate-900">${esc(name)}</td>
            <td class="py-2.5 px-3 whitespace-nowrap">
              <span class="px-2.5 py-0.5 text-xs font-semibold rounded-full ${rem.cls}">${esc(rem.text)}</span>
            </td>
            <td class="py-2.5 px-3 text-slate-600 whitespace-nowrap">${esc(formatDateTR(lastProgressDate))}</td>
          </tr>
        `;
      })
      .join('');
  }

  function observeContractsTable() {
    const target = document.querySelector('#contractsTableSection tbody');
    if (!target) return;
    const observer = new MutationObserver(() => render());
    observer.observe(target, { childList: true, subtree: true });
  }

  document.addEventListener('click', (e) => {
    if (e.target.closest('[data-nav-contracts]')) {
      document.getElementById('kkyOverviewSection')?.classList.add('hidden');
      document.getElementById('contractsStatsSection')?.classList.remove('hidden');
      document.getElementById('contractsTableSection')?.classList.remove('hidden');
    }
  });

  if (window.KKYDashboard?.refresh) {
    const origRefresh = window.KKYDashboard.refresh.bind(window.KKYDashboard);
    window.KKYDashboard.refresh = (...args) => {
      const out = origRefresh(...args);
      render();
      return out;
    };
  }

  window.KKYBus?.on?.('data:loaded', (p) => {
    if (!p?.module || p.module === 'contracts') render();
  });
  window.KKYBus?.on?.('data:changed', (p) => {
    if (!p?.module || p.module === 'contracts') render();
  });

  document.addEventListener('DOMContentLoaded', () => {
    observeContractsTable();
    render();
  });

  setTimeout(() => {
    observeContractsTable();
    render();
  }, 600);
})();
