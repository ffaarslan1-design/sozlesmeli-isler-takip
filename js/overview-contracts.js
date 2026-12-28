(function () {
  'use strict';

  const CONTRACTS_STORAGE_KEY = 'sozlesmeli_isler_data_v2';
  const MODAL_PAY_STORAGE_KEY = 'kky_ov_modal_payments_v1';

  let sortMode = 'order';
  let renderTimer = null;
  let harvestTimer = null;
  let renderToken = 0;
  let activeModalContractName = '';
  const modalPaymentCache = new Map();

  function esc(v) {
    const d = document.createElement('div');
    d.textContent = v == null ? '' : String(v);
    return d.innerHTML;
  }

  function normText(v) {
    return String(v || '')
      .replace(/\s+/g, ' ')
      .trim()
      .toLocaleLowerCase('tr-TR');
  }

  function parseDate(val) {
    if (!val) return null;
    if (val instanceof Date) {
      return isNaN(val.getTime())
        ? null
        : new Date(val.getFullYear(), val.getMonth(), val.getDate());
    }
    const s = String(val).trim();
    if (!s || s === '-') return null;

    const ymd = s.match(/^(\d{4})-(\d{2})-(\d{2})$/);
    if (ymd) {
      const d = new Date(Number(ymd[1]), Number(ymd[2]) - 1, Number(ymd[3]));
      return isNaN(d.getTime()) ? null : d;
    }

    if (/^\d{4}-\d{2}-\d{2}T/.test(s)) {
      const tmp = new Date(s);
      if (!isNaN(tmp.getTime())) {
        const localYmd = tmp.toLocaleDateString('sv-SE', { timeZone: 'Europe/Istanbul' });
        const m = localYmd.match(/^(\d{4})-(\d{2})-(\d{2})$/);
        if (m) return new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
        return new Date(tmp.getFullYear(), tmp.getMonth(), tmp.getDate());
      }
    }

    const tr = s.match(/^(\d{1,2})[./-](\d{1,2})[./-](\d{4})/);
    if (tr) {
      const d = new Date(Number(tr[3]), Number(tr[2]) - 1, Number(tr[1]));
      return isNaN(d.getTime()) ? null : d;
    }

    const d = new Date(s);
    return isNaN(d.getTime()) ? null : new Date(d.getFullYear(), d.getMonth(), d.getDate());
  }

  function toYMDLocal(d) {
    if (!d) return null;
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  }

  function formatDateTR(d) {
    if (!d) return '-';
    return d.toLocaleDateString('tr-TR', { day: '2-digit', month: '2-digit', year: 'numeric' });
  }

  function diffDaysFromToday(endDate) {
    const now = new Date();
    const todayUtc = Date.UTC(now.getFullYear(), now.getMonth(), now.getDate());
    const endUtc = Date.UTC(endDate.getFullYear(), endDate.getMonth(), endDate.getDate());
    return Math.round((endUtc - todayUtc) / 86400000);
  }

  function parseMoney(val) {
    if (typeof val === 'number') return Number.isFinite(val) ? val : 0;
    const s = String(val || '').trim();
    if (!s) return 0;
    const m = s.match(/([\d.]+,\d{1,2}|\d[\d.]*)/);
    if (!m) return 0;
    const raw = m[1];
    const normalized = raw.includes(',')
      ? raw.replace(/\./g, '').replace(',', '.')
      : raw.replace(/,/g, '');
    const n = parseFloat(normalized);
    return Number.isFinite(n) ? n : 0;
  }

  function formatMoneyCompact(num) {
    if (!Number.isFinite(num) || num <= 0) return '₺0';
    return num.toLocaleString('tr-TR', {
      style: 'currency',
      currency: 'TRY',
      maximumFractionDigits: 0
    });
  }

  function formatMoneyExact(num) {
    if (!Number.isFinite(num) || num <= 0) return '₺0,00';
    return num.toLocaleString('tr-TR', {
      style: 'currency',
      currency: 'TRY',
      minimumFractionDigits: 2,
      maximumFractionDigits: 2
    });
  }

  function summarizeHakedisler(arr) {
    if (!Array.isArray(arr) || !arr.length) return null;

    let latestDate = null;
    let latestAmountNum = null;
    let latestSeq = -1;
    let totalAmountNum = 0;
    let count = 0;

    arr.forEach((item, idx) => {
      if (!item || typeof item !== 'object') return;
      const d = parseDate(item.date || item.hakedis_tarihi || item.tarih);
      const amt = parseMoney(item.amount ?? item.tutar);
      const labelNum = parseInt(String(item.label || '').replace(/\D+/g, ''), 10);
      const seq = Number.isFinite(labelNum) && labelNum > 0 ? labelNum : idx + 1;

      if (!d && amt <= 0) return;
      count += 1;
      if (amt > 0) totalAmountNum += amt;

      const isNewer =
        (d && (!latestDate || d > latestDate)) ||
        (d && latestDate && d.getTime() === latestDate.getTime() && seq >= latestSeq) ||
        (!d && !latestDate && seq >= latestSeq);

      if (isNewer) {
        if (d) latestDate = d;
        if (amt > 0) latestAmountNum = amt;
        latestSeq = seq;
      } else if (latestAmountNum == null && amt > 0) {
        latestAmountNum = amt;
      }
    });

    if (!latestDate && totalAmountNum <= 0) return null;
    return { latestDate, latestAmountNum, latestSeq, totalAmountNum, count };
  }

  function getRawContracts() {
    const api = window.KKYContracts;
    const mem = [
      api?.getAll?.(),
      api?.getItems?.(),
      api?.getList?.(),
      api?.list,
      api?.items,
      api?.rows,
      api?.data,
      api?.contracts,
      api?.state?.contracts
    ].find((v) => Array.isArray(v) && v.length > 0);
    if (mem) return mem;

    for (const st of [window.localStorage, window.sessionStorage]) {
      if (!st) continue;
      try {
        const raw = st.getItem(CONTRACTS_STORAGE_KEY);
        if (!raw) continue;
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed) && parsed.length) return parsed;
        if (Array.isArray(parsed?.contracts) && parsed.contracts.length) return parsed.contracts;
      } catch (_) {}
    }
    return [];
  }

  function restoreModalFallbackCache() {
    modalPaymentCache.clear();
    try {
      const raw = JSON.parse(localStorage.getItem(MODAL_PAY_STORAGE_KEY) || '{}');
      Object.entries(raw).forEach(([key, val]) => {
        if (!val || typeof val !== 'object') return;
        const d = parseDate(val.latestDateYMD || val.latestDate);
        modalPaymentCache.set(normText(key), {
          latestDate: d,
          latestAmountNum: val.latestAmountNum != null ? Number(val.latestAmountNum) : null,
          latestSeq: Number(val.latestSeq) || 0,
          totalAmountNum: Number(val.totalAmountNum) || 0,
          count: Number(val.count) || 0
        });
      });
    } catch (_) {}
  }

  function persistModalFallbackCache() {
    try {
      const serialized = Object.fromEntries(
        [...modalPaymentCache.entries()].map(([k, v]) => [
          k,
          {
            latestDateYMD: v.latestDate ? toYMDLocal(v.latestDate) : null,
            latestAmountNum: v.latestAmountNum ?? null,
            latestSeq: v.latestSeq || 0,
            totalAmountNum: v.totalAmountNum || 0,
            count: v.count || 0
          }
        ])
      );
      localStorage.setItem(MODAL_PAY_STORAGE_KEY, JSON.stringify(serialized));
    } catch (_) {}
  }

  function buildContractsList() {
    const rawList = getRawContracts();
    const byId = new Map();
    const byName = new Map();

    rawList.forEach((row) => {
      if (!row || typeof row !== 'object') return;
      if (row.id != null) byId.set(String(row.id), row);
      const name = row.is_adi || row.name || row.title || row.work_name || '';
      if (name) byName.set(normText(name), row);
    });

    const section = document.getElementById('contractsTableSection');
    const domRows = section ? [...section.querySelectorAll('tbody tr')] : [];

    if (domRows.length > 0) {
      return domRows
        .map((tr, i) => {
          const tds = [...tr.querySelectorAll('td')];
          if (tds.length < 4) return null;

          const rowId =
            tr.dataset?.id ||
            tr.dataset?.contractId ||
            tr.querySelector('[data-id],[data-contract-id]')?.getAttribute('data-id') ||
            null;

          const name = (tds[1]?.textContent || '').replace(/\s+/g, ' ').trim() || '-';
          const normName = normText(name);
          const raw =
            (rowId ? byId.get(String(rowId)) : null) ||
            byName.get(normName) ||
            rawList[i] ||
            null;

          const siraRaw = (tds[0]?.textContent || '').replace(/\s+/g, ' ').trim();
          const orderNo = /^\d+$/.test(siraRaw)
            ? parseInt(siraRaw, 10)
            : /^\d+$/.test(String(raw?.sira_no || ''))
              ? parseInt(raw.sira_no, 10)
              : i + 1;

          const startDate =
            parseDate(raw?.baslangic_tarihi || raw?.sozlesme_tarihi) ||
            parseDate(tds[6]?.textContent);
          const endDate =
            parseDate(raw?.bitis_tarihi) ||
            parseDate(tds[7]?.textContent);

          const contractAmountNum =
            parseMoney(raw?.sozlesme_tutari) ||
            parseMoney(tds[3]?.textContent);

          const hakedisArr = Array.isArray(raw?.hakedisler) ? raw.hakedisler : [];
          const summary = summarizeHakedisler(hakedisArr);
          const fallback = modalPaymentCache.get(normName) || null;

          const latestDate = summary?.latestDate || fallback?.latestDate || null;
          const latestAmountNum = summary?.latestAmountNum ?? fallback?.latestAmountNum ?? null;
          const totalPaidAmountNum =
            summary?.totalAmountNum ??
            fallback?.totalAmountNum ??
            parseMoney(tds[8]?.textContent);
          const count = summary?.count || fallback?.count || hakedisArr.length || 0;
          const paidPct =
            contractAmountNum > 0
              ? Math.max(0, Math.min(100, Math.round((totalPaidAmountNum / contractAmountNum) * 100)))
              : 0;

          return {
            id: rowId || raw?.id || null,
            normName,
            orderNo,
            name: raw?.is_adi || name,
            contractor: raw?.yuklenici_firma || (tds[2]?.textContent || '').trim() || '-',
            duration: raw?.is_suresi || (tds[4]?.textContent || '').trim() || '',
            startDate,
            endDate,
            diffDays: endDate ? diffDaysFromToday(endDate) : null,
            contractAmountNum,
            paidPct,
            pay: { latestDate, latestAmountNum, totalPaidAmountNum, count }
          };
        })
        .filter(Boolean);
    }

    return rawList.map((raw, i) => {
      const name = raw.is_adi || raw.name || '-';
      const normName = normText(name);
      const startDate = parseDate(raw.baslangic_tarihi || raw.sozlesme_tarihi);
      const endDate = parseDate(raw.bitis_tarihi);
      const contractAmountNum = parseMoney(raw.sozlesme_tutari);
      const hakedisArr = Array.isArray(raw.hakedisler) ? raw.hakedisler : [];
      const summary = summarizeHakedisler(hakedisArr);
      const fallback = modalPaymentCache.get(normName) || null;

      const latestDate = summary?.latestDate || fallback?.latestDate || null;
      const latestAmountNum = summary?.latestAmountNum ?? fallback?.latestAmountNum ?? null;
      const totalPaidAmountNum = summary?.totalAmountNum ?? fallback?.totalAmountNum ?? 0;
      const count = summary?.count || fallback?.count || hakedisArr.length || 0;
      const paidPct =
        contractAmountNum > 0
          ? Math.max(0, Math.min(100, Math.round((totalPaidAmountNum / contractAmountNum) * 100)))
          : 0;

      return {
        id: raw.id || null,
        normName,
        orderNo: /^\d+$/.test(String(raw.sira_no || '')) ? parseInt(raw.sira_no, 10) : i + 1,
        name,
        contractor: raw.yuklenici_firma || '-',
        duration: raw.is_suresi || '',
        startDate,
        endDate,
        diffDays: endDate ? diffDaysFromToday(endDate) : null,
        contractAmountNum,
        paidPct,
        pay: { latestDate, latestAmountNum, totalPaidAmountNum, count }
      };
    });
  }

  function getUrgencyTheme(item) {
    if (item.diffDays == null) {
      return {
        border: 'border-l-slate-300',
        rankBg: 'bg-slate-100 text-slate-600',
        pillBg: 'bg-slate-100 text-slate-600 border-slate-200',
        barCls: 'bg-slate-300',
        bigVal: '—',
        bigSub: 'tarih yok',
        elapsedPct: 0
      };
    }

    let elapsedPct = 50;
    if (item.startDate && item.endDate && item.endDate > item.startDate) {
      const now = new Date();
      const total = Math.max(1, (item.endDate - item.startDate) / 86400000);
      const elapsed = (now - item.startDate) / 86400000;
      elapsedPct = Math.max(0, Math.min(100, Math.round((elapsed / total) * 100)));
    } else if (item.diffDays <= 0) {
      elapsedPct = 100;
    }

    if (item.diffDays < 0) {
      return {
        border: 'border-l-rose-500',
        rankBg: 'bg-rose-100 text-rose-700',
        pillBg: 'bg-rose-50 text-rose-700 border-rose-200',
        barCls: 'bg-gradient-to-r from-rose-500 to-red-600',
        bigVal: `${Math.abs(item.diffDays)}`,
        bigSub: 'gün geçti',
        elapsedPct: 100
      };
    }
    if (item.diffDays === 0) {
      return {
        border: 'border-l-amber-500',
        rankBg: 'bg-amber-100 text-amber-800',
        pillBg: 'bg-amber-50 text-amber-800 border-amber-300',
        barCls: 'bg-gradient-to-r from-amber-400 to-orange-500',
        bigVal: 'Bugün',
        bigSub: 'bitiyor',
        elapsedPct: 100
      };
    }
    if (item.diffDays <= 30) {
      return {
        border: 'border-l-amber-500',
        rankBg: 'bg-amber-100 text-amber-800',
        pillBg: 'bg-amber-50 text-amber-800 border-amber-200',
        barCls: 'bg-gradient-to-r from-amber-400 to-orange-500',
        bigVal: `${item.diffDays}`,
        bigSub: 'gün var',
        elapsedPct: Math.max(elapsedPct, 82)
      };
    }
    if (item.diffDays <= 90) {
      return {
        border: 'border-l-indigo-500',
        rankBg: 'bg-indigo-100 text-indigo-700',
        pillBg: 'bg-indigo-50 text-indigo-700 border-indigo-200',
        barCls: 'bg-gradient-to-r from-indigo-500 to-blue-500',
        bigVal: `${item.diffDays}`,
        bigSub: 'gün var',
        elapsedPct
      };
    }
    return {
      border: 'border-l-emerald-500',
      rankBg: 'bg-emerald-100 text-emerald-700',
      pillBg: 'bg-emerald-50 text-emerald-700 border-emerald-200',
      barCls: 'bg-gradient-to-r from-emerald-500 to-teal-500',
      bigVal: `${item.diffDays}`,
      bigSub: 'gün var',
      elapsedPct
    };
  }

  function render() {
    const section = document.getElementById('overviewContractsSummary');
    if (!section) return;

    ++renderToken;
    const items = [...buildContractsList()];
    if (sortMode === 'days') {
      items.sort((a, b) => {
        if (a.diffDays == null && b.diffDays == null) return a.orderNo - b.orderNo;
        if (a.diffDays == null) return 1;
        if (b.diffDays == null) return -1;
        return a.diffDays - b.diffDays;
      });
    } else {
      items.sort((a, b) => a.orderNo - b.orderNo);
    }

    const totalCount = items.length;
    const criticalCount = items.filter((x) => x.diffDays != null && x.diffDays >= 0 && x.diffDays <= 30).length;
    const overdueCount = items.filter((x) => x.diffDays != null && x.diffDays < 0).length;
    const totalPaid = items.reduce((sum, x) => sum + (x.pay.totalPaidAmountNum || 0), 0);
    const totalContract = items.reduce((sum, x) => sum + (x.contractAmountNum || 0), 0);
    const overallPct = totalContract > 0 ? Math.min(100, Math.round((totalPaid / totalContract) * 100)) : 0;

    const headerHtml = `
      <div class="flex flex-wrap items-center justify-between gap-3 mb-4">
        <div class="flex items-center gap-3">
          <div class="w-10 h-10 rounded-xl bg-indigo-50 text-indigo-600 flex items-center justify-center shrink-0">
            <svg class="w-5 h-5" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24">
              <path stroke-linecap="round" stroke-linejoin="round" d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z"/>
            </svg>
          </div>
          <div>
            <h3 class="text-base font-bold text-slate-900">Sözleşmeli İşler Özeti</h3>
            <p class="text-xs text-slate-500">Bitiş tarihine kalan gün, son hakediş tarihi ve toplam ödenen hakediş tutarı</p>
          </div>
        </div>
        <div class="flex items-center gap-2 flex-wrap">
          <div class="inline-flex rounded-xl bg-slate-100 p-1 text-xs font-semibold">
            <button type="button" data-ov-sort="order"
              class="px-2.5 py-1 rounded-lg transition cursor-pointer ${sortMode === 'order' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-500 hover:text-slate-700'}">
              Sıra (1-${totalCount || 'N'})
            </button>
            <button type="button" data-ov-sort="days"
              class="px-2.5 py-1 rounded-lg transition cursor-pointer ${sortMode === 'days' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-500 hover:text-slate-700'}">
              En Yakın Bitiş
            </button>
          </div>
          <button type="button" data-nav-contracts
            class="px-3.5 py-1.5 text-xs font-semibold rounded-xl bg-indigo-600 text-white hover:bg-indigo-700 transition cursor-pointer">
            Tüm Sözleşmeler
          </button>
        </div>
      </div>
    `;

    if (!items.length) {
      section.innerHTML = headerHtml + '<div class="py-10 text-center text-sm text-slate-400">Kayıtlı sözleşmeli iş bulunamadı.</div>';
      return;
    }

    const kpiHtml = `
      <div class="grid grid-cols-2 lg:grid-cols-4 gap-3 mb-4">
        <div class="rounded-xl border border-slate-200 bg-slate-50/80 px-3.5 py-2.5">
          <div class="text-[11px] font-medium text-slate-500">Toplam İş</div>
          <div class="text-lg font-extrabold text-slate-900 tabular-nums mt-0.5">${totalCount}</div>
        </div>
        <div class="rounded-xl border border-amber-200/80 bg-amber-50/60 px-3.5 py-2.5">
          <div class="text-[11px] font-medium text-amber-700">Yaklaşan (≤ 30 gün)</div>
          <div class="text-lg font-extrabold text-amber-800 tabular-nums mt-0.5">${criticalCount}</div>
        </div>
        <div class="rounded-xl border border-rose-200/80 bg-rose-50/60 px-3.5 py-2.5">
          <div class="text-[11px] font-medium text-rose-700">Süresi Geçen</div>
          <div class="text-lg font-extrabold text-rose-700 tabular-nums mt-0.5">${overdueCount}</div>
        </div>
        <div class="rounded-xl border border-emerald-200/80 bg-emerald-50/60 px-3.5 py-2.5">
          <div class="text-[11px] font-medium text-emerald-700">Toplam Ödenen (%${overallPct})</div>
          <div class="text-sm font-extrabold text-emerald-800 tabular-nums mt-1 truncate">${esc(formatMoneyCompact(totalPaid))}</div>
        </div>
      </div>
    `;

    const cardsHtml = items
      .map((c) => {
        const theme = getUrgencyTheme(c);
        const pay = c.pay;
        const payDateText = pay.latestDate ? formatDateTR(pay.latestDate) : 'Tarih girilmemiş';
        const payDateSub =
          pay.latestAmountNum != null
            ? `Son hakediş: ${formatMoneyCompact(pay.latestAmountNum)}`
            : pay.count > 0
              ? `${pay.count} hakediş kaydı`
              : 'Hakediş kaydı yok';

        return `
          <div class="rounded-2xl border border-slate-200 border-l-4 ${theme.border} bg-white hover:shadow-md hover:border-indigo-200 transition p-4 flex flex-col justify-between gap-3">
            <div class="flex items-start justify-between gap-3">
              <div class="flex items-start gap-3 min-w-0">
                <div class="w-8 h-8 rounded-xl ${theme.rankBg} font-extrabold text-sm flex items-center justify-center shrink-0 tabular-nums">${esc(c.orderNo)}</div>
                <div class="min-w-0">
                  <div class="text-sm font-bold text-slate-900 leading-snug line-clamp-2" title="${esc(c.name)}">${esc(c.name)}</div>
                  <div class="text-xs text-slate-500 mt-1 truncate">${esc(c.contractor)}</div>
                </div>
              </div>
              <div class="shrink-0 min-w-[78px] px-2.5 py-1.5 rounded-xl border ${theme.pillBg} text-center">
                <div class="text-base font-extrabold leading-none tabular-nums">${esc(theme.bigVal)}</div>
                <div class="text-[10px] font-semibold mt-1 opacity-90">${esc(theme.bigSub)}</div>
              </div>
            </div>
            <div>
              <div class="flex items-center justify-between text-[11px] text-slate-500 mb-1.5 gap-2">
                <span class="truncate">${esc(c.startDate ? `Başl: ${formatDateTR(c.startDate)}` : (c.duration ? `Süre: ${c.duration}` : 'Zaman İlerlemesi'))}</span>
                <span class="font-medium text-slate-700 whitespace-nowrap">${esc(c.endDate ? `Bitiş: ${formatDateTR(c.endDate)}` : 'Bitiş girilmemiş')}</span>
              </div>
              <div class="w-full h-2 bg-slate-100 rounded-full overflow-hidden">
                <div class="h-full ${theme.barCls} rounded-full transition-all duration-300" style="width:${theme.elapsedPct}%"></div>
              </div>
            </div>
            <div class="grid grid-cols-2 gap-2.5 pt-2.5 border-t border-slate-100">
              <div class="rounded-xl bg-slate-50 px-3 py-2 flex flex-col justify-center">
                <div class="text-[10px] font-semibold text-slate-500 mb-0.5">Son Hakediş Tarihi</div>
                <div class="text-xs font-bold ${pay.latestDate ? 'text-slate-900' : 'text-slate-500'} tabular-nums truncate">${esc(payDateText)}</div>
                <div class="text-[10px] text-slate-400 mt-0.5 truncate">${esc(payDateSub)}</div>
              </div>
              <div class="rounded-xl bg-slate-50 px-3 py-2 flex flex-col justify-center">
                <div class="text-[10px] font-semibold text-slate-500 mb-0.5">Toplam Ödenen Hakediş Tutarı</div>
                <div class="text-xs font-bold text-indigo-700 tabular-nums truncate">${esc(formatMoneyExact(pay.totalPaidAmountNum))}</div>
                <div class="text-[10px] text-slate-400 mt-0.5 truncate">Toplamın %${c.paidPct}'i</div>
              </div>
            </div>
          </div>
        `;
      })
      .join('');

    section.innerHTML = `${headerHtml}${kpiHtml}<div class="grid grid-cols-1 md:grid-cols-2 gap-4">${cardsHtml}</div>`;
  }

  function scheduleRender() {
    clearTimeout(renderTimer);
    renderTimer = setTimeout(render, 60);
  }

  function harvestModalPayments() {
    const jobNameEl = document.getElementById('paymentsModalJobName');
    const listEl = document.getElementById('quickPaymentsList');
    const rawTitle = (jobNameEl?.textContent || '').trim();
    if (rawTitle) {
      activeModalContractName = normText(rawTitle.replace(/HAKEDİŞ LİSTESİ.*/i, '').trim());
    }
    if (!activeModalContractName || !listEl) return;

    const rows = [...listEl.querySelectorAll('.grid')];
    const items = (rows.length ? rows : [listEl]).map((r) => ({
      date: r.querySelector('input[type="date"]')?.value || '',
      amount: r.querySelector('input[type="number"]')?.value || 0
    }));
    const summary = summarizeHakedisler(items);
    if (summary) {
      modalPaymentCache.set(activeModalContractName, summary);
      persistModalFallbackCache();
      render();
    }
  }

  function hookPaymentsModal() {
    if (typeof window.openPaymentsModal === 'function' && !window.openPaymentsModal.__ovHooked) {
      const orig = window.openPaymentsModal;
      const hooked = (...args) => {
        const out = orig.apply(window, args);
        [100, 350, 850].forEach((ms) => setTimeout(harvestModalPayments, ms));
        return out;
      };
      hooked.__ovHooked = true;
      window.openPaymentsModal = hooked;
    }
    if (typeof window.updatePaymentField === 'function' && !window.updatePaymentField.__ovHooked) {
      const orig = window.updatePaymentField;
      const hooked = (...args) => {
        const out = orig.apply(window, args);
        clearTimeout(harvestTimer);
        harvestTimer = setTimeout(harvestModalPayments, 120);
        return out;
      };
      hooked.__ovHooked = true;
      window.updatePaymentField = hooked;
    }
  }

  function observeContractsTable() {
    const target = document.querySelector('#contractsTableSection tbody');
    if (!target || target.dataset.ovObserved === '1') return;
    target.dataset.ovObserved = '1';
    new MutationObserver(scheduleRender).observe(target, { childList: true, subtree: true });
  }

  document.addEventListener('click', (e) => {
    const sortBtn = e.target.closest('[data-ov-sort]');
    if (sortBtn) {
      sortMode = sortBtn.dataset.ovSort === 'days' ? 'days' : 'order';
      render();
      return;
    }
    if (e.target.closest('#paymentsModal button')) {
      [150, 500, 1100].forEach((ms) => setTimeout(harvestModalPayments, ms));
    }
    if (e.target.closest('[data-nav-contracts]')) {
      document.getElementById('kkyOverviewSection')?.classList.add('hidden');
      document.getElementById('contractsStatsSection')?.classList.remove('hidden');
      document.getElementById('contractsTableSection')?.classList.remove('hidden');
    }
  });

  ['data:loaded', 'data:changed', 'payments:loaded', 'payments:changed', 'hakedis:changed'].forEach((ev) => {
    window.KKYBus?.on?.(ev, (p) => {
      if (!p?.module || p.module === 'contracts' || p.module === 'payments' || p.module === 'hakedis') {
        scheduleRender();
      }
    });
  });

  window.KKYOverviewContracts = Object.freeze({
    refresh: scheduleRender,
    setContractTable: scheduleRender,
    setPaymentsTable: scheduleRender
  });

  restoreModalFallbackCache();
  document.addEventListener('DOMContentLoaded', () => {
    hookPaymentsModal();
    observeContractsTable();
    scheduleRender();
  });
  [400, 1400].forEach((ms) =>
    setTimeout(() => {
      hookPaymentsModal();
      observeContractsTable();
      render();
    }, ms)
  );
})();
