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

  function getContractsFromDom() {
    const section = document.getElementById('contractsTableSection');
    if (!section) return [];

    const headers = [...section.querySelectorAll('thead th')].map((th) =>
      th.textContent.trim().toLocaleLowerCase('tr-TR')
    );
    const findIdx = (patterns) => headers.findIndex((h) => patterns.some((p) => h.includes(p)));

    let nameIdx = findIdx(['işin adı', 'sözleşme', 'proje', 'ad', 'konu']);
    const endIdx = findIdx(['bitiş', 'son tarih', 'süre sonu']);
    const progressIdx = findIdx(['hakediş', 'ödeme', 'ilerleme']);

    return [...section.querySelectorAll('tbody tr')]
      .map((tr) => {
        const tds = [...tr.querySelectorAll('td')].map((td) => td.textContent.trim());
        if (!tds.length) return null;

        if (nameIdx < 0) {
          const fallback = tds.findIndex((t, i) => t && !/^\d+$/.test(t) && i > 0);
          nameIdx = fallback >= 0 ? fallback : 0;
        }

        const dates = tds.filter((t) => /\d{4}-\d{2}-\d{2}|\d{2}[./]\d{2}[./]\d{4}/.test(t));
        return {
          name: tds[nameIdx] || tds[1] || tds[0] || '-',
          end_date: (endIdx >= 0 ? tds[endIdx] : null) || dates[0] || null,
          last_progress_date: (progressIdx >= 0 ? tds[progressIdx] : null) || dates[dates.length - 1] || '-'
        };
      })
      .filter(Boolean);
  }

  function render() {
    const body = document.getElementById('overviewContractsBody');
    if (!body) return;

    const list = getContractsFromDom();
    if (!list.length) {
      body.innerHTML = '<tr><td colspan="3" class="py-6 text-center text-slate-400">Kayıtlı sözleşmeli iş bulunamadı.</td></tr>';
      return;
    }

    body.innerHTML = list
      .slice(0, 8)
      .map((c) => {
        const rem = remainingLabel(c.end_date);
        return `
          <tr class="hover:bg-slate-50">
            <td class="py-2.5 px-3 font-medium text-slate-900">${esc(c.name)}</td>
            <td class="py-2.5 px-3 whitespace-nowrap">
              <span class="px-2.5 py-0.5 text-xs font-semibold rounded-full ${rem.cls}">${esc(rem.text)}</span>
            </td>
            <td class="py-2.5 px-3 text-slate-600 whitespace-nowrap">${esc(formatDateTR(c.last_progress_date))}</td>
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
