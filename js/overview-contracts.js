(function () {
  'use strict';

  const STORAGE_KEY = 'sozlesmeli_isler_data_v2';
  const MODAL_CACHE_KEY = 'kky_ov_modal_payments_v1';

  let sortMode = 'order';
  let externalContracts = null;
  let renderTimer = null;
  let harvestTimer = null;
  let activeModalName = '';
  const modalCache = new Map();

  function esc(v) {
    const d = document.createElement('div');
    d.textContent = v == null ? '' : String(v);
    return d.innerHTML;
  }

  function norm(v) {
    return String(v || '').replace(/\s+/g, ' ').trim().toLocaleLowerCase('tr-TR');
  }

  // YYYY-MM-DD ve ISO tarihleri yerel gün bazında parse eder (UTC kayması yapmaz)
  function parseDate(val) {
    if (!val) return null;
    if (val instanceof Date) {
      return isNaN(val.getTime()) ? null : new Date(val.getFullYear(), val.getMonth(), val.getDate());
    }
    const s = String(val).trim();
    if (!s || s === '-') return null;

    const ymd = s.match(/^(\d{4})-(\d{2})-(\d{2})/);
    if (ymd) {
      const d = new Date(Number(ymd[1]), Number(ymd[2]) - 1, Number(ymd[3]));
      return isNaN(d.getTime()) ? null : d;
    }

    const tr = s.match(/^(\d{1,2})[./-](\d{1,2})[./-](\d{4})/);
    if (tr) {
      const d = new Date(Number(tr[3]), Number(tr[2]) - 1, Number(tr[1]));
      return isNaN(d.getTime()) ? null : d;
    }

    const d = new Date(s);
    return isNaN(d.getTime()) ? null : new Date(d.getFullYear(), d.getMonth(), d.getDate());
  }

  function fmtDateTR(d) {
    if (!d) return '-';
    return `${String(d.getDate()).padStart(2, '0')}.${String(d.getMonth() + 1).padStart(2, '0')}.${d.getFullYear()}`;
  }

  function toYMD(d) {
    if (!d) return null;
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  }

  function daysDiff(endDate) {
    if (!endDate) return null;
    const now = new Date();
    const today = Date.UTC(now.getFullYear(), now.getMonth(), now.getDate());
    const end = Date.UTC(endDate.getFullYear(), endDate.getMonth(), endDate.getDate());
    return Math.round((end - today) / 86400000);
  }

  function parseMoney(val) {
    if (typeof val === 'number') return Number.isFinite(val) ? val : 0;
    const s = String(val || '').trim();
    if (!s) return 0;
    const m = s.match(/([\d.]+,\d{1,2}|\d[\d.]*)/);
    if (!m) return 0;
    const raw = m[1];
    const normalized = raw.includes(',') ? raw.replace(/\./g, '').replace(',', '.') : raw.replace(/,/g, '');
    const n = parseFloat(normalized);
    return Number.isFinite(n) ? n : 0;
  }

  function fmtMoneyCompact(n) {
    if (!Number.isFinite(n) || n <= 0) return '₺0';
    return n.toLocaleString('tr-TR', { style: 'currency', currency: 'TRY', maximumFractionDigits: 0 });
  }

  function fmtMoneyExact(n) {
    if (!Number.isFinite(n) || n <= 0) return '₺0,00';
    return n.toLocaleString('tr-TR', { style: 'currency', currency: 'TRY', minimumFractionDigits: 2, maximumFractionDigits: 2 });
  }

  function summarizeHakedisler(list) {
    if (!Array.isArray(list) || !list.length) return null;
    let latestDate = null;
    let latestAmount = null;
    let latestSeq = -1;
    let totalAmount = 0;
    let count = 0;

    list.forEach((item, idx) => {
      if (!item || typeof item !== 'object') return;
      const d = parseDate(item.date || item.hakedis_tarihi || item.tarih);
      const amt = parseMoney(item.amount ?? item.tutar);
      const seqMatch = String(item.label || '').match(/\d+/);
      const seq = seqMatch ? parseInt(seqMatch[0], 10) : idx + 1;

      if (!d && amt <= 0) return;
      count += 1;
      if (amt > 0) totalAmount += amt;

      const newer =
        (d && (!latestDate || d > latestDate)) ||
        (d && latestDate && d.getTime() === latestDate.getTime() && seq >= latestSeq) ||
        (!d && !latestDate && seq >= latestSeq);

      if (newer) {
        if (d) latestDate = d;
        if (amt > 0) latestAmount = amt;
        latestSeq = seq;
      } else if (latestAmount == null && amt > 0) {
        latestAmount = amt;
      }
    });

    if (!latestDate && totalAmount <= 0) return null;
    return { latestDate, latestAmount, totalAmount, count };
  }

  function loadModalCache() {
    modalCache.clear();
    try {
      const raw = JSON.parse(localStorage.getItem(MODAL_CACHE_KEY) || '{}');
      Object.entries(raw).forEach(([k, v]) => {
        if (!v) return;
        modalCache.set(norm(k), {
          latestDate: parseDate(v.latestDateYMD || v.latestDate),
          latestAmount: v.latestAmount != null ? Number(v.latestAmount) : null,
          totalAmount: Number(v.totalAmount) || 0,
          count: Number(v.count) || 0
        });
      });
    } catch (_) {}
  }

  function saveModalCache() {
    try {
      const obj = Object.fromEntries(
        [...modalCache.entries()].map(([k, v]) => [
          k,
          {
            latestDateYMD: v.latestDate ? toYMD(v.latestDate) : null,
            latestAmount: v.latestAmount ?? null,
            totalAmount: v.totalAmount || 0,
            count: v.count || 0
          }
        ])
      );
      localStorage.setItem(MODAL_CACHE_KEY, JSON.stringify(obj));
    } catch (_) {}
  }

  function getContractsSource() {
    if (Array.isArray(externalContracts) && externalContracts.length) return externalContracts;

    const api = window.KKYContracts;
    const mem = [
      api?.getAll?.(),
      api?.getItems?.(),
      api?.list,
      api?.items,
      api?.contracts
    ].find((v) => Array.isArray(v) && v.length);
    if (mem) return mem;

    for (const st of [window.localStorage, window.sessionStorage]) {
      if (!st) continue;
      try {
        const raw = st.getItem(STORAGE_KEY);
        if (!raw) continue;
        const p = JSON.parse(raw);
        if (Array.isArray(p) && p.length) return p;
        if (Array.isArray(p?.contracts) && p.contracts.length) return p.contracts;
      } catch (_) {}
    }
    return [];
  }

  function buildItems() {
    const rawList = getContractsSource();
    const byId = new Map();
    const byName = new Map();

    rawList.forEach((r) => {
      if (!r || typeof r !== 'object') return;
      if (r.id != null) byId.set(String(r.id), r);
      const n = r.is_adi || r.name || r.title || '';
      if (n) byName.set(norm(n), r);
    });

    const tableRows = [...document.querySelectorAll('#contractsTableSection tbody tr')];
    const base = tableRows.length
      ? tableRows.map((tr, i) => {
          const tds = [...tr.querySelectorAll('td')];
          const rowId = tr.dataset?.id || tr.querySelector('[data-id]')?.getAttribute('data-id') || null;
          const domName = (tds[1]?.textContent || '').replace(/\s+/g, ' ').trim();
          const raw = (rowId ? byId.get(String(rowId)) : null) || byName.get(norm(domName)) || rawList[i] || {};
          return { tr, tds, raw, i };
        })
      : rawList.map((raw, i) => ({ tr: null, tds: [], raw, i }));

    return base
      .filter(({ tds, raw }) => (tds.length ? tds.length >= 4 : Boolean(raw)))
      .map(({ tds, raw, i }) => {
        const name = raw.is_adi || raw.name || (tds[1]?.textContent || '').trim() || '-';
        const nName = norm(name);
        const orderRaw = (tds[0]?.textContent || raw.sira_no || '').trim();
        const orderNo = /^\d+$/.test(orderRaw) ? parseInt(orderRaw, 10) : i + 1;

        const startDate = parseDate(raw.baslangic_tarihi || raw.sozlesme_tarihi || tds[6]?.textContent);
        const endDate = parseDate(raw.bitis_tarihi || tds[7]?.textContent);
        const diff = daysDiff(endDate);

        const contractAmount = parseMoney(raw.sozlesme_tutari) || parseMoney(tds[3]?.textContent);
        const hakedisSummary = summarizeHakedisler(raw.hakedisler);
        const fallback = modalCache.get(nName) || null;

        const latestDate = hakedisSummary?.latestDate || fallback?.latestDate || null;
        const latestAmount = hakedisSummary?.latestAmount ?? fallback?.latestAmount ?? null;
        const totalPaid = hakedisSummary?.totalAmount ?? fallback?.totalAmount ?? parseMoney(tds[8]?.textContent);
        const count = hakedisSummary?.count || fallback?.count || (Array.isArray(raw.hakedisler) ? raw.hakedisler.length : 0);
        const paidPct = contractAmount > 0 ? Math.max(0, Math.min(100, Math.round((totalPaid / contractAmount) * 100))) : 0;

        return {
          orderNo,
          name,
          contractor: raw.yuklenici_firma || (tds[2]?.textContent || '').trim() || '-',
          duration: raw.is_suresi || (tds[4]?.textContent || '').trim() || '',
          startDate,
          endDate,
          diff,
          contractAmount,
          paidPct,
          latestDate,
          latestAmount,
          totalPaid,
          count
        };
      });
  }

  function themeForDiff(diff) {
    if (diff == null) return { border: 'border-l-slate-300', badge: 'bg-slate-100 text-slate-600 border-slate-200', bar: 'bg-slate-300', val: '—', sub: 'tarih yok', pct: 0 };
    if (diff < 0) return { border: 'border-l-rose-500', badge: 'bg-rose-50 text-rose-700 border-rose-200', bar: 'bg-rose-500', val: `${Math.abs(diff)}`, sub: 'gün geçti', pct: 100 };
    if (diff === 0) return { border: 'border-l-amber-500', badge: 'bg-amber-50 text-amber-800 border-amber-200', bar: 'bg-amber-500', val: 'Bugün', sub: 'bitiyor', pct: 100 };
    if (diff <= 30) return { border: 'border-l-amber-500', badge: 'bg-amber-50 text-amber-800 border-amber-200', bar: 'bg-amber-500', val: `${diff}`, sub: 'gün var', pct: 85 };
    if (diff <= 90) return { border: 'border-l-indigo-500', badge: 'bg-indigo-50 text-indigo-700 border-indigo-200', bar: 'bg-indigo-500', val: `${diff}`, sub: 'gün var', pct: 60 };
    return { border: 'border-l-emerald-500', badge: 'bg-emerald-50 text-emerald-700 border-emerald-200', bar: 'bg-emerald-500', val: `${diff}`, sub: 'gün var', pct: 35 };
  }

  function render() {
    const section = document.getElementById('overviewContractsSummary');
    if (!section) return;

    const items = [...buildItems()];
    if (sortMode === 'days') {
      items.sort((a, b) => (a.diff ?? 999999) - (b.diff ?? 999999) || a.orderNo - b.orderNo);
    } else {
      items.sort((a, b) => a.orderNo - b.orderNo);
    }

    const totalCount = items.length;
    const criticalCount = items.filter((x) => x.diff != null && x.diff >= 0 && x.diff <= 30).length;
    const overdueCount = items.filter((x) => x.diff != null && x.diff < 0).length;
    const totalPaidAll = items.reduce((s, x) => s + (x.totalPaid || 0), 0);
    const totalContractAll = items.reduce((s, x) => s + (x.contractAmount || 0), 0);
    const overallPct = totalContractAll > 0 ? Math.min(100, Math.round((totalPaidAll / totalContractAll) * 100)) : 0;

    const header = `
      <div class="flex flex-wrap items-center justify-between gap-3 mb-4">
        <div>
          <h3 class="text-base font-bold text-slate-900">Sözleşmeli İşler Özeti</h3>
          <p class="text-xs text-slate-500">Bitiş tarihine kalan gün, son hakediş tarihi ve toplam ödenen tutar</p>
        </div>
        <div class="flex items-center gap-2">
          <div class="inline-flex rounded-xl bg-slate-100 p-1 text-xs font-semibold">
            <button type="button" data-ov-sort="order" class="px-2.5 py-1 rounded-lg cursor-pointer ${sortMode === 'order' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-500'}">Sıra</button>
            <button type="button" data-ov-sort="days" class="px-2.5 py-1 rounded-lg cursor-pointer ${sortMode === 'days' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-500'}">En Yakın Bitiş</button>
          </div>
          <button type="button" data-nav-contracts class="px-3.5 py-1.5 text-xs font-semibold rounded-xl bg-indigo-600 text-white hover:bg-indigo-700 cursor-pointer">Tüm Sözleşmeler</button>
        </div>
      </div>
    `;

    if (!items.length) {
      section.innerHTML = header + '<div class="py-8 text-center text-sm text-slate-400">Kayıtlı sözleşmeli iş bulunamadı.</div>';
      return;
    }

    const kpis = `
      <div class="grid grid-cols-2 lg:grid-cols-4 gap-3 mb-4">
        <div class="rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5">
          <div class="text-[11px] text-slate-500">Toplam İş</div>
          <div class="text-lg font-extrabold text-slate-900 tabular-nums">${totalCount}</div>
        </div>
        <div class="rounded-xl border border-amber-200 bg-amber-50/70 px-3.5 py-2.5">
          <div class="text-[11px] text-amber-700">Yaklaşan (≤ 30 gün)</div>
          <div class="text-lg font-extrabold text-amber-800 tabular-nums">${criticalCount}</div>
        </div>
        <div class="rounded-xl border border-rose-200 bg-rose-50/70 px-3.5 py-2.5">
          <div class="text-[11px] text-rose-700">Süresi Geçen</div>
          <div class="text-lg font-extrabold text-rose-700 tabular-nums">${overdueCount}</div>
        </div>
        <div class="rounded-xl border border-emerald-200 bg-emerald-50/70 px-3.5 py-2.5">
          <div class="text-[11px] text-emerald-700">Toplam Ödenen (%${overallPct})</div>
          <div class="text-sm font-extrabold text-emerald-800 tabular-nums mt-1 truncate">${esc(fmtMoneyCompact(totalPaidAll))}</div>
        </div>
      </div>
    `;

    const cards = items
      .map((c) => {
        const t = themeForDiff(c.diff);
        const dateText = c.latestDate ? fmtDateTR(c.latestDate) : 'Tarih girilmemiş';
        const dateSub = c.latestAmount != null ? `Son: ${fmtMoneyCompact(c.latestAmount)}` : c.count ? `${c.count} hakediş` : 'Kayıt yok';

        return `
          <div class="rounded-2xl border border-slate-200 border-l-4 ${t.border} bg-white p-4 flex flex-col justify-between gap-3">
            <div class="flex items-start justify-between gap-3">
              <div class="min-w-0">
                <div class="text-xs font-bold text-indigo-600">#${esc(c.orderNo)} · ${esc(c.contractor)}</div>
                <div class="text-sm font-bold text-slate-900 leading-snug mt-0.5 line-clamp-2" title="${esc(c.name)}">${esc(c.name)}</div>
              </div>
              <div class="shrink-0 min-w-[76px] px-2.5 py-1.5 rounded-xl border ${t.badge} text-center">
                <div class="text-base font-extrabold leading-none tabular-nums">${esc(t.val)}</div>
                <div class="text-[10px] font-semibold mt-1">${esc(t.sub)}</div>
              </div>
            </div>

            <div>
              <div class="flex items-center justify-between text-[11px] text-slate-500 mb-1">
                <span>${esc(c.startDate ? `Başl: ${fmtDateTR(c.startDate)}` : c.duration || 'Süre')}</span>
                <span class="font-medium text-slate-700">${esc(c.endDate ? `Bitiş: ${fmtDateTR(c.endDate)}` : 'Bitiş yok')}</span>
              </div>
              <div class="w-full h-2 bg-slate-100 rounded-full overflow-hidden">
                <div class="h-full ${t.bar} rounded-full" style="width:${t.pct}%"></div>
              </div>
            </div>

            <div class="grid grid-cols-2 gap-2.5 pt-2.5 border-t border-slate-100">
              <div class="rounded-xl bg-slate-50 px-3 py-2">
                <div class="text-[10px] font-semibold text-slate-500">Son Hakediş Tarihi</div>
                <div class="text-xs font-bold text-slate-900 tabular-nums mt-0.5">${esc(dateText)}</div>
                <div class="text-[10px] text-slate-400 truncate">${esc(dateSub)}</div>
              </div>
              <div class="rounded-xl bg-slate-50 px-3 py-2">
                <div class="text-[10px] font-semibold text-slate-500">Toplam Ödenen</div>
                <div class="text-xs font-bold text-indigo-700 tabular-nums mt-0.5">${esc(fmtMoneyExact(c.totalPaid))}</div>
                <div class="text-[10px] text-slate-400">Toplamın %${c.paidPct}'i</div>
              </div>
            </div>
          </div>
        `;
      })
      .join('');

    section.innerHTML = `${header}${kpis}<div class="grid grid-cols-1 md:grid-cols-2 gap-4">${cards}</div>`;
  }

  function scheduleRender() {
    clearTimeout(renderTimer);
    renderTimer = setTimeout(render, 60);
  }

  function harvestModal() {
    const titleEl = document.getElementById('paymentsModalJobName');
    const listEl = document.getElementById('quickPaymentsList');
    if (titleEl?.textContent) activeModalName = norm(titleEl.textContent.replace(/HAKEDİŞ LİSTESİ.*/i, ''));
    if (!activeModalName || !listEl) return;

    const rows = [...listEl.querySelectorAll('.grid')];
    const items = (rows.length ? rows : [listEl]).map((r) => ({
      date: r.querySelector('input[type="date"]')?.value || '',
      amount: r.querySelector('input[type="number"]')?.value || 0
    }));
    const s = summarizeHakedisler(items);
    if (s) {
      modalCache.set(activeModalName, s);
      saveModalCache();
      render();
    }
  }

  document.addEventListener('click', (e) => {
    const sortBtn = e.target.closest('[data-ov-sort]');
    if (sortBtn) {
      sortMode = sortBtn.dataset.ovSort === 'days' ? 'days' : 'order';
      render();
      return;
    }
    if (e.target.closest('#paymentsModal button')) {
      [150, 500, 1100].forEach((ms) => setTimeout(harvestModal, ms));
    }
    if (e.target.closest('[data-nav-contracts]')) {
      document.getElementById('kkyOverviewSection')?.classList.add('hidden');
      document.getElementById('contractsStatsSection')?.classList.remove('hidden');
      document.getElementById('contractsTableSection')?.classList.remove('hidden');
    }
  });

  ['data:loaded', 'data:changed', 'payments:loaded', 'payments:changed', 'hakedis:changed'].forEach((ev) => {
    window.KKYBus?.on?.(ev, () => scheduleRender());
  });

  window.KKYOverviewContracts = Object.freeze({
    refresh: scheduleRender,
    setContracts: (arr) => {
      externalContracts = Array.isArray(arr) ? arr : null;
      scheduleRender();
    }
  });

  loadModalCache();
  document.addEventListener('DOMContentLoaded', () => {
    const tbody = document.querySelector('#contractsTableSection tbody');
    if (tbody && tbody.dataset.ovObs !== '1') {
      tbody.dataset.ovObs = '1';
      new MutationObserver(scheduleRender).observe(tbody, { childList: true, subtree: true });
    }
    scheduleRender();
  });
  [300, 1200].forEach((ms) => setTimeout(render, ms));
})();
