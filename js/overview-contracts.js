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
    const tr = s.match(/^(\d{2})[./](\d{2})[./](\d{4})$/);
    if (tr) return new Date(Number(tr[3]), Number(tr[2]) - 1, Number(tr[1]));
    const d = new Date(s);
    return isNaN(d.getTime()) ? null : d;
  }

  function formatDateTR(val) {
    const d = parseDate(val);
    return d ? d.toLocaleDateString('tr-TR') : (val || '-');
  }

  function calcRemainingFromEnd(endDate, durationText) {
    const end = parseDate(endDate);
    if (!end) {
      return {
        text: durationText ? `${durationText} (Bitiş yok)` : '-',
        cls: 'bg-slate-100 text-slate-600'
      };
    }

    const now = new Date();
    const diffDays = Math.ceil(
      (new Date(end.getFullYear(), end.getMonth(), end.getDate()) -
        new Date(now.getFullYear(), now.getMonth(), now.getDate())) /
        86400000
    );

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

  function extractHakedisSummary(cellText, rawRecord) {
    const dates = [
      rawRecord?.last_progress_date,
      rawRecord?.last_payment_date,
      rawRecord?.last_hakedis_date
    ]
      .map(parseDate)
      .filter(Boolean);

    if (dates.length) {
      dates.sort((a, b) => b - a);
      return dates[0].toLocaleDateString('tr-TR');
    }

    const m = String(cellText || '').match(/(\d+)\s*Hakediş/i);
    return m ? `${m[1]} Hakediş (Tarih yok)` : '-';
  }

  function getMemoryContractsByName() {
    const api = window.KKYContracts;
    const list =
      api?.getAll?.() ||
      api?.getItems?.() ||
      api?.list ||
      api?.items ||
      [];
    const map = new Map();
    if (Array.isArray(list)) {
      list.forEach((item) => {
        const key = String(item?.name || item?.title || item?.work_name || '').trim();
        if (key) map.set(key, item);
      });
    }
    return map;
  }

  function getContractsFromDom() {
    const section = document.getElementById('contractsTableSection');
    if (!section) return [];

    const memMap = getMemoryContractsByName();
    const rows = [...section.querySelectorAll('tbody tr')];

    return rows
      .map((tr) => {
        const tds = [...tr.querySelectorAll('td')].map((td) => td.textContent.trim());
        if (tds.length < 5) return null;

        const name = tds[1] || '-';
        const duration = tds[4] || '';
        const endDate = tds[7] || '';
        const paymentCell = tds[8] || '';
        const raw = memMap.get(name) || null;

        return {
          name,
          end_date: raw?.end_date || endDate,
          duration: raw?.duration_text || duration,
          last_progress_text: extractHakedisSummary(paymentCell, raw)
        };
      })
      .filter(Boolean);
  }

  function render() {
    const body = document.getElementById('overviewContractsBody');
    if (!body) return;

    const list = getContractsFromDom();
    if (!list.length) {
      body.innerHTML =
        '<tr><td colspan="3" class="py-6 text-center text-slate-400">Kayıtlı sözleşmeli iş bulunamadı.</td></tr>';
      return;
    }

    body.innerHTML = list
      .slice(0, 8)
      .map((c) => {
        const rem = calcRemainingFromEnd(c.end_date, c.duration);
        return `
          <tr class="hover:bg-slate-50">
            <td class="py-2.5 px-3 font-medium text-slate-900">${esc(c.name)}</td>
            <td class="py-2.5 px-3 whitespace-nowrap">
              <span class="px-2.5 py-0.5 text-xs font-semibold rounded-full ${rem.cls}">${esc(rem.text)}</span>
            </td>
            <td class="py-2.5 px-3 text-slate-600 whitespace-nowrap">${esc(c.last_progress_text)}</td>
          </tr>
        `;
      })
      .join('');
  }

  function observeContractsTable() {
    const target = document.querySelector('#contractsTableSection tbody');
    if (!target) return;
    new MutationObserver(() => render()).observe(target, { childList: true, subtree: true });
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
