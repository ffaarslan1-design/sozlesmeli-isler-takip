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
    return d ? d.toLocaleDateString('tr-TR') : null;
  }

  function parseDurationMonths(text) {
    const m = String(text || '').match(/(\d+)\s*ay/i);
    return m ? parseInt(m[1], 10) : null;
  }

  function computeTimeline(raw, domEnd, domStart, domDuration) {
    const start = parseDate(raw?.start_date || raw?.contract_date || domStart);
    let end = parseDate(raw?.end_date || raw?.expiry_date || domEnd);
    const months = Number(raw?.duration_months) || parseDurationMonths(domDuration);

    if (!end && start && months) {
      end = new Date(start.getFullYear(), start.getMonth() + months, start.getDate());
    }

    const now = new Date();
    const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());

    if (!end) {
      return {
        badgeText: months ? `${months} Ay Süreli` : 'Tarih Girilmemiş',
        badgeCls: 'bg-slate-100 text-slate-600 border-slate-200',
        barCls: 'bg-slate-300',
        percent: 0,
        detail: 'Bitiş tarihi bekleniyor'
      };
    }

    const endDay = new Date(end.getFullYear(), end.getMonth(), end.getDate());
    const diffDays = Math.ceil((endDay - today) / 86400000);

    let percent = 50;
    if (start && endDay > start) {
      const total = Math.max(1, (endDay - start) / 86400000);
      const elapsed = (today - start) / 86400000;
      percent = Math.max(0, Math.min(100, Math.round((elapsed / total) * 100)));
    } else if (diffDays <= 0) {
      percent = 100;
    }

    if (diffDays < 0) {
      return {
        badgeText: `${Math.abs(diffDays)} gün geçti`,
        badgeCls: 'bg-rose-50 text-rose-700 border-rose-200',
        barCls: 'bg-rose-500',
        percent: 100,
        detail: `Bitiş: ${endDay.toLocaleDateString('tr-TR')}`
      };
    }
    if (diffDays <= 30) {
      return {
        badgeText: diffDays === 0 ? 'Bugün bitiyor' : `${diffDays} gün kaldı`,
        badgeCls: 'bg-amber-50 text-amber-700 border-amber-200',
        barCls: 'bg-amber-500',
        percent: Math.max(percent, 85),
        detail: `Bitiş: ${endDay.toLocaleDateString('tr-TR')}`
      };
    }

    const remMonths = Math.floor(diffDays / 30);
    const remDays = diffDays % 30;
    return {
      badgeText: remDays > 0 ? `${remMonths} ay ${remDays} gün` : `${remMonths} ay kaldı`,
      badgeCls: 'bg-emerald-50 text-emerald-700 border-emerald-200',
      barCls: 'bg-emerald-500',
      percent,
      detail: `Bitiş: ${endDay.toLocaleDateString('tr-TR')}`
    };
  }

  function cleanPaymentCell(text) {
    const raw = String(text || '').replace(/\s+/g, ' ').trim();
    const amountMatch = raw.match(/₺[\d.,]+/);
    const countMatch = raw.match(/(\d+)\s*Hakediş/i);
    return {
      amount: amountMatch ? amountMatch[0] : '-',
      countText: countMatch ? `${countMatch[1]} hakediş` : ''
    };
  }

  async function fetchLatestPaymentsMap() {
    const client = window.supabaseClient || window.supabase;
    if (!client?.from) return new Map();

    const tables = ['contract_payments', 'progress_payments', 'hakedis', 'payments'];
    for (const table of tables) {
      try {
        const { data, error } = await client.from(table).select('*');
        if (!error && Array.isArray(data) && data.length) {
          const map = new Map();
          data.forEach((row) => {
            const cid = row.contract_id || row.work_id;
            if (!cid) return;
            const d = parseDate(
              row.payment_date || row.approval_date || row.paid_at || row.created_at
            );
            if (!d) return;
            const prev = map.get(cid);
            if (!prev || d > prev) map.set(cid, d);
          });
          if (map.size) return map;
        }
      } catch (_) {}
    }
    return new Map();
  }

  function getContractsMeta() {
    const api = window.KKYContracts;
    const list = api?.getAll?.() || api?.getItems?.() || api?.list || api?.items || [];
    const byName = new Map();
    if (Array.isArray(list)) {
      list.forEach((c) => {
        const key = String(c?.name || c?.title || c?.work_name || '').trim();
        if (key) byName.set(key, c);
      });
    }
    return byName;
  }

  function getDomContracts() {
    const section = document.getElementById('contractsTableSection');
    if (!section) return [];
    const metaByName = getContractsMeta();

    return [...section.querySelectorAll('tbody tr')]
      .map((tr) => {
        const tds = [...tr.querySelectorAll('td')].map((td) => td.textContent.trim());
        if (tds.length < 5) return null;
        const name = tds[1] || '-';
        const raw = metaByName.get(name) || null;
        return {
          id: raw?.id || null,
          name,
          contractor: tds[2] || raw?.contractor || '-',
          contractAmount: tds[3] || '-',
          duration: tds[4] || '',
          startDate: tds[5] || tds[6] || '',
          endDate: tds[7] || '',
          payment: cleanPaymentCell(tds[8] || ''),
          raw
        };
      })
      .filter(Boolean);
  }

  async function render() {
    const section = document.getElementById('overviewContractsSummary');
    if (!section) return;

    const items = getDomContracts();
    const paymentsMap = await fetchLatestPaymentsMap();

    const headerHtml = `
      <div class="flex flex-wrap items-center justify-between gap-3 mb-4">
        <div>
          <h3 class="text-base font-bold text-slate-900">Sözleşmeli İşler Özeti</h3>
          <p class="text-xs text-slate-500">Kalan süre, ödenen tutar ve son hakediş durumu</p>
        </div>
        <button type="button" data-nav-contracts
          class="px-3.5 py-1.5 text-xs font-semibold rounded-xl bg-indigo-600 text-white hover:bg-indigo-700 cursor-pointer">
          Tüm Sözleşmeler
        </button>
      </div>
    `;

    if (!items.length) {
      section.innerHTML =
        headerHtml +
        '<div class="py-8 text-center text-sm text-slate-400">Kayıtlı sözleşmeli iş bulunamadı.</div>';
      return;
    }

    const cards = items
      .slice(0, 8)
      .map((c) => {
        const tl = computeTimeline(c.raw, c.endDate, c.startDate, c.duration);
        const latestPayDate = c.id ? paymentsMap.get(c.id) : null;
        const hakedisLabel = latestPayDate
          ? `Son Hakediş: ${latestPayDate.toLocaleDateString('tr-TR')}`
          : c.payment.countText
            ? `${c.payment.countText} · Tarih yok`
            : 'Hakediş tarihi yok';

        return `
          <div class="group rounded-2xl border border-slate-200 bg-slate-50/60 hover:bg-white hover:border-indigo-200 transition p-4 flex flex-col justify-between gap-3">
            <div class="flex items-start justify-between gap-3">
              <div class="min-w-0">
                <div class="text-sm font-bold text-slate-900 truncate" title="${esc(c.name)}">${esc(c.name)}</div>
                <div class="text-xs text-slate-500 mt-0.5 truncate">${esc(c.contractor)}</div>
              </div>
              <span class="shrink-0 px-2.5 py-1 text-[11px] font-semibold rounded-full border ${tl.badgeCls}">
                ${esc(tl.badgeText)}
              </span>
            </div>

            <div>
              <div class="w-full h-1.5 bg-slate-200 rounded-full overflow-hidden">
                <div class="h-full ${tl.barCls} rounded-full transition-all" style="width:${tl.percent}%"></div>
              </div>
              <div class="flex items-center justify-between text-[11px] text-slate-500 mt-1.5">
                <span>${esc(tl.detail)}</span>
                <span>${esc(c.contractAmount)}</span>
              </div>
            </div>

            <div class="pt-2.5 border-t border-slate-200/80 flex items-center justify-between text-xs">
              <span class="font-semibold text-slate-800">${esc(c.payment.amount)}</span>
              <span class="text-slate-500">${esc(hakedisLabel)}</span>
            </div>
          </div>
        `;
      })
      .join('');

    section.innerHTML = `${headerHtml}<div class="grid grid-cols-1 md:grid-cols-2 gap-3.5">${cards}</div>`;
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
