(function () {
  'use strict';

  const STORAGE_KEY = 'sozlesmeli_isler_data_v2';
  const MODAL_CACHE_KEY = 'kky_ov_modal_payments_v1';
  const META_CACHE_KEY = 'kky_ov_contract_meta_v1';

  let sortMode = 'order';
  let externalContracts = null;
  let renderTimer = null;
  let harvestTimer = null;
  let activeModalName = '';
  const modalCache = new Map();
  const metaCache = new Map();

  function esc(v) {
    const d = document.createElement('div');
    d.textContent = v == null ? '' : String(v);
    return d.innerHTML;
  }

  function norm(v) {
    return String(v || '').replace(/\s+/g, ' ').trim().toLocaleLowerCase('tr-TR');
  }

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

  function loadCaches() {
    modalCache.clear();
    metaCache.clear();
    try {
      const rawPay = JSON.parse(localStorage.getItem(MODAL_CACHE_KEY) || '{}');
      Object.entries(rawPay).forEach(([k, v]) => {
        if (!v) return;
        modalCache.set(norm(k), {
          latestDate: parseDate(v.latestDateYMD || v.latestDate),
          latestAmount: v.latestAmount != null ? Number(v.latestAmount) : null,
          totalAmount: Number(v.totalAmount) || 0,
          count: Number(v.count) || 0
        });
      });
    } catch (_) {}

    try {
      const rawMeta = JSON.parse(localStorage.getItem(META_CACHE_KEY) || '{}');
      Object.entries(rawMeta).forEach(([k, v]) => {
        if (!v) return;
        metaCache.set(norm(k), {
          startDate: parseDate(v.startYMD),
          endDate: parseDate(v.endYMD),
          duration: v.duration || '',
          contractor: v.contractor || '',
          contractAmount: Number(v.contractAmount) || 0,
          orderNo: Number(v.orderNo) || 0
        });
      });
    } catch (_) {}
  }

  function saveCaches() {
    try {
      const payObj = Object.fromEntries(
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
      localStorage.setItem(MODAL_CACHE_KEY, JSON.stringify(payObj));
    } catch (_) {}

    try {
      const metaObj = Object.fromEntries(
        [...metaCache.entries()].map(([k, v]) => [
          k,
          {
            startYMD: v.startDate ? toYMD(v.startDate) : null,
            endYMD: v.endDate ? toYMD(v.endDate) : null,
            duration: v.duration || '',
            contractor: v.contractor || '',
            contractAmount: v.contractAmount || 0,
            orderNo: v.orderNo || 0
          }
        ])
      );
      localStorage.setItem(META_CACHE_KEY, JSON.stringify(metaObj));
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

  function extractDatesFromRowText(tds) {
    const found = [];
    tds.forEach((td, idx) => {
      const txt = (td?.textContent || '').trim();
      const d = parseDate(txt);
      if (d) found.push({ idx, date: d });
    });
    return found;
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

    let metaDirty = false;

    const result = base
      .filter(({ tds, raw }) => (tds.length ? tds.length >= 4 : Boolean(raw)))
      .map(({ tds, raw, i }) => {
        const name = raw.is_adi || raw.name || (tds[1]?.textContent || '').trim() || '-';
        const nName = norm(name);
        const cachedMeta = metaCache.get(nName) || null;

        const orderRaw = String(raw.sira_no || (tds[0]?.textContent || '')).trim();
        const orderNo = /^\d+$/.test(orderRaw)
          ? parseInt(orderRaw, 10)
          : cachedMeta?.orderNo || i + 1;

        const rowDates = extractDatesFromRowText(tds);
        const startDate =
          parseDate(raw.baslangic_tarihi) ||
          parseDate(raw.sozlesme_tarihi) ||
          parseDate(tds[6]?.textContent) ||
          rowDates[1]?.date ||
          cachedMeta?.startDate ||
          null;

        const endDate =
          parseDate(raw.bitis_tarihi) ||
          parseDate(tds[7]?.textContent) ||
          rowDates[2]?.date ||
          (rowDates.length >= 2 ? rowDates[rowDates.length - 1].date : null) ||
          cachedMeta?.endDate ||
          null;

        const duration = raw.is_suresi || (tds[4]?.textContent || '').trim() || cachedMeta?.duration || '';
        const contractor = raw.yuklenici_firma || (tds[2]?.textContent || '').trim() || cachedMeta?.contractor || '-';
        const contractAmount =
          parseMoney(raw.sozlesme_tutari) ||
          parseMoney(tds[3]?.textContent) ||
          cachedMeta?.contractAmount ||
          0;

        if (startDate || endDate || duration || contractor !== '-' || contractAmount > 0) {
          const prev = cachedMeta || {};
          if (
            toYMD(prev.startDate) !== toYMD(startDate) ||
            toYMD(prev.endDate) !== toYMD(endDate) ||
            prev.duration !== duration ||
            prev.contractor !== contractor ||
            prev.contractAmount !== contractAmount ||
            prev.orderNo !== orderNo
          ) {
            metaCache.set(nName, { startDate, endDate, duration, contractor, contractAmount, orderNo });
            metaDirty = true;
          }
        }

        const diff = daysDiff(endDate);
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
          contractor,
          duration,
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

    if (metaDirty) saveCaches();
    return result;
  }

  function themeForItem(item) {
    const diff = item.diff;
    let elapsedPct = 40;
    if (item.startDate && item.endDate && item.endDate > item.startDate) {
      const total = Math.max(1, (item.endDate - item.startDate) / 86400000);
      const elapsed = (Date.now() - item.startDate.getTime()) / 86400000;
      elapsedPct = Math.max(0, Math.min(100, Math.round((elapsed / total) * 100)));
    }

    if (diff == null) {
      return { border: 'border-l-slate-300', rank: 'bg-slate-100 text-slate-600', badge: 'bg-slate-100 text-slate-600 border-slate-200', bar: 'bg-slate-300', val: '—', sub: 'tarih yok', pct: 0 };
    }
    if (diff < 0) {
      return { border: 'border-l-rose-500', rank: 'bg-rose-100 text-rose-700', badge: 'bg-rose-50 text-rose-700 border-rose-200', bar: 'bg-rose-500', val: `${Math.abs(diff)}`, sub: 'gün geçti', pct: 100 };
    }
    if (diff === 0) {
      return { border: 'border-l-amber-500', rank: 'bg-amber-100 text-amber-800', badge: 'bg-amber-50 text-amber-800 border-amber-200', bar: 'bg-amber-500', val: 'Bugün', sub: 'bitiyor', pct: 100 };
    }
    if (diff <= 30) {
      return { border: 'border-l-amber-500', rank: 'bg-amber-100 text-amber-800', badge: 'bg-amber-50 text-amber-800 border-amber-200', bar: 'bg-amber-500', val: `${diff}`, sub: 'gün var', pct: Math.max(elapsedPct, 85) };
    }
    if (diff <= 90) {
      return { border: 'border-l-indigo-500', rank: 'bg-indigo-100 text-indigo-700', badge: 'bg-indigo-50 text-indigo-700 border-indigo-200', bar: 'bg-indigo-500', val: `${diff}`, sub: 'gün var', pct: elapsedPct };
    }
    return { border: 'border-l-emerald-500', rank: 'bg-emerald-100 text-emerald-700', badge: 'bg-emerald-50 text-emerald-700 border-emerald-200', bar: 'bg-emerald-500', val: `${diff}`, sub: 'gün var', pct: elapsedPct };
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
        <div class="flex items-center gap-3">
          <div class="w-10 h-10 rounded-xl bg-indigo-50 text-indigo-600 flex items-center justify-center shrink-0">
            <svg class="w-5 h-5" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24">
              <path stroke-linecap="round" stroke-linejoin="round" d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z"/>
            </svg>
          </div>
          <div>
            <h3 class="text-base font-bold text-slate-900">Sözleşmeli İşler Özeti</h3>
            <p class="text-xs text-slate-500">Bitiş tarihine kalan gün, son hakediş tarihi ve toplam ödenen tutar</p>
          </div>
        </div>
        <div class="flex items-center gap-2 flex-wrap">
          <div class="inline-flex rounded-xl bg-slate-100 p-1 text-xs font-semibold">
            <button type="button" data-ov-sort="order" class="px-2.5 py-1 rounded-lg cursor-pointer transition ${sortMode === 'order' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-500 hover:text-slate-700'}">Sıra (1-${totalCount || 'N'})</button>
            <button type="button" data-ov-sort="days" class="px-2.5 py-1 rounded-lg cursor-pointer transition ${sortMode === 'days' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-500 hover:text-slate-700'}">En Yakın Bitiş</button>
          </div>
          <button type="button" data-nav-contracts class="px-3.5 py-1.5 text-xs font-semibold rounded-xl bg-indigo-600 text-white hover:bg-indigo-700 cursor-pointer transition">Tüm Sözleşmeler</button>
        </div>
      </div>
    `;

    if (!items.length) {
      section.innerHTML = header + '<div class="py-8 text-center text-sm text-slate-400">Kayıtlı sözleşmeli iş bulunamadı.</div>';
      return;
    }

    const kpis = `
      <div class="grid grid-cols-2 lg:grid-cols-4 gap-3 mb-4">
        <div class="rounded-xl border border-slate-200 bg-slate-50/80 px-3.5 py-2.5">
          <div class="text-[11px] font-medium text-slate-500">Toplam İş</div>
          <div class="text-lg font-extrabold text-slate-900 tabular-nums mt-0.5">${totalCount}</div>
        </div>
        <div class="rounded-xl border border-amber-200 bg-amber-50/70 px-3.5 py-2.5">
          <div class="text-[11px] font-medium text-amber-700">Yaklaşan (≤ 30 gün)</div>
          <div class="text-lg font-extrabold text-amber-800 tabular-nums mt-0.5">${criticalCount}</div>
        </div>
        <div class="rounded-xl border border-rose-200 bg-rose-50/70 px-3.5 py-2.5">
          <div class="text-[11px] font-medium text-rose-700">Süresi Geçen</div>
          <div class="text-lg font-extrabold text-rose-700 tabular-nums mt-0.5">${overdueCount}</div>
        </div>
        <div class="rounded-xl border border-emerald-200 bg-emerald-50/70 px-3.5 py-2.5">
          <div class="text-[11px] font-medium text-emerald-700">Toplam Ödenen (%${overallPct})</div>
          <div class="text-sm font-extrabold text-emerald-800 tabular-nums mt-1 truncate">${esc(fmtMoneyCompact(totalPaidAll))}</div>
        </div>
      </div>
    `;

    const cards = items
      .map((c) => {
        const t = themeForItem(c);
        const dateText = c.latestDate ? fmtDateTR(c.latestDate) : 'Tarih girilmemiş';
        const dateSub = c.latestAmount != null ? `Son hakediş: ${fmtMoneyCompact(c.latestAmount)}` : c.count ? `${c.count} hakediş kaydı` : 'Hakediş kaydı yok';

        return `
          <div class="rounded-2xl border border-slate-200 border-l-4 ${t.border} bg-white hover:shadow-md hover:border-indigo-200 transition p-4 flex flex-col justify-between gap-3">
            <div class="flex items-start justify-between gap-3">
              <div class="flex items-start gap-3 min-w-0">
                <div class="w-8 h-8 rounded-xl ${t.rank} font-extrabold text-sm flex items-center justify-center shrink-0 tabular-nums">${esc(c.orderNo)}</div>
                <div class="min-w-0">
                  <div class="text-sm font-bold text-slate-900 leading-snug line-clamp-2" title="${esc(c.name)}">${esc(c.name)}</div>
                  <div class="text-xs text-slate-500 mt-0.5 truncate">${esc(c.contractor)}</div>
                </div>
              </div>
              <div class="shrink-0 min-w-[78px] px-2.5 py-1.5 rounded-xl border ${t.badge} text-center">
                <div class="text-base font-extrabold leading-none tabular-nums">${esc(t.val)}</div>
                <div class="text-[10px] font-semibold mt-1">${esc(t.sub)}</div>
              </div>
            </div>

            <div>
              <div class="flex items-center justify-between text-[11px] text-slate-500 mb-1.5 gap-2">
                <span class="truncate">${esc(c.startDate ? `Başl: ${fmtDateTR(c.startDate)}` : (c.duration ? `Süre: ${c.duration}` : 'Zaman İlerlemesi'))}</span>
                <span class="font-medium text-slate-700 whitespace-nowrap">${esc(c.endDate ? `Bitiş: ${fmtDateTR(c.endDate)}` : 'Bitiş girilmemiş')}</span>
              </div>
              <div class="w-full h-2 bg-slate-100 rounded-full overflow-hidden">
                <div class="h-full ${t.bar} rounded-full transition-all duration-300" style="width:${t.pct}%"></div>
              </div>
            </div>

            <div class="grid grid-cols-2 gap-2.5 pt-2.5 border-t border-slate-100">
              <div class="rounded-xl bg-slate-50 px-3 py-2 flex flex-col justify-center">
                <div class="text-[10px] font-semibold text-slate-500 mb-0.5">Son Hakediş Tarihi</div>
                <div class="text-xs font-bold ${c.latestDate ? 'text-slate-900' : 'text-slate-500'} tabular-nums truncate">${esc(dateText)}</div>
                <div class="text-[10px] text-slate-400 mt-0.5 truncate">${esc(dateSub)}</div>
              </div>
              <div class="rounded-xl bg-slate-50 px-3 py-2 flex flex-col justify-center">
                <div class="text-[10px] font-semibold text-slate-500 mb-0.5">Toplam Ödenen Hakediş Tutarı</div>
                <div class="text-xs font-bold text-indigo-700 tabular-nums truncate">${esc(fmtMoneyExact(c.totalPaid))}</div>
                <div class="text-[10px] text-slate-400 mt-0.5 truncate">Toplamın %${c.paidPct}'i</div>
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
      saveCaches();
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

  loadCaches();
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
