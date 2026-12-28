(function () {
  'use strict';

  function esc(v) {
    const d = document.createElement('div');
    d.textContent = v == null ? '' : String(v);
    return d.innerHTML;
  }

  function formatDateTR(val) {
    if (!val) return '-';
    const d = new Date(val);
    return isNaN(d.getTime()) ? String(val).slice(0, 10) : d.toLocaleDateString('tr-TR');
  }

  function remainingLabel(endDate) {
    if (!endDate) return { text: '-', cls: 'bg-slate-100 text-slate-600' };
    const end = new Date(endDate);
    if (isNaN(end.getTime())) return { text: '-', cls: 'bg-slate-100 text-slate-600' };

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

  function getContracts() {
    return (
      window.KKYContracts?.getAll?.() ||
      window.KKYState?.contracts ||
      window.contractsData ||
      []
    );
  }

  function render() {
    const body = document.getElementById('overviewContractsBody');
    if (!body) return;

    const list = getContracts();
    if (!Array.isArray(list) || list.length === 0) {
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

  document.addEventListener('click', (e) => {
    if (e.target.closest('[data-nav-contracts]')) {
      document.getElementById('kkyOverviewSection')?.classList.add('hidden');
      document.getElementById('contractsStatsSection')?.classList.remove('hidden');
      document.getElementById('contractsTableSection')?.classList.remove('hidden');
    }
  });

  window.KKYBus?.on('data:loaded', (p) => {
    if (!p?.module || p.module === 'contracts') render();
  });
  window.KKYBus?.on('data:changed', (p) => {
    if (!p?.module || p.module === 'contracts') render();
  });
  document.addEventListener('DOMContentLoaded', render);
  setTimeout(render, 500);
})();
