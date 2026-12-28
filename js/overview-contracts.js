(function () {
  'use strict';

  const CONTRACTS_STORAGE_KEY = 'sozlesmeli_isler_data_v2';
  const MODAL_PAY_STORAGE_KEY = 'kky_ov_modal_payments_v1';

  const ENABLE_REMOTE_TABLE_PROBE = true;
  const ENABLE_PAYMENT_TABLE_PROBE = false;

  let sortMode = 'order';
  let preferredPayTable = null;
  let preferredContractTable = 'sozlesmeli_isler';
  let remoteCache = null;
  let remoteFetchedAt = 0;
  let renderTimer = null;
  let harvestTimer = null;
  let retryTimer = null;
  let renderToken = 0;
  let activeModalContractName = '';

  const failedTables = new Set();
  const modalPaymentCache = new Map();

  const CONTRACT_TABLE_CANDIDATES = [
    'sozlesmeli_isler',
    'contracts',
    'kky_contracts',
    'sozlesmeler',
    'contract_works'
  ];

  const PAYMENT_TABLE_CANDIDATES = [
    'contract_payments',
    'progress_payments',
    'contract_progress_payments',
    'contract_progress',
    'hakedis',
    'hakedisler',
    'hakedis_kayitlari',
    'contract_hakedis',
    'payments',
    'contract_invoices'
  ];

  const NAME_KEYS = ['is_adi', 'isin_adi', 'name', 'title', 'work_name', 'contract_name'];
  const CONTRACTOR_KEYS = ['yuklenici_firma', 'contractor', 'vendor', 'company', 'firma'];
  const DURATION_KEYS = ['is_suresi', 'isin_suresi', 'duration'];
  const AMOUNT_TOTAL_KEYS = ['sozlesme_tutari', 'contract_amount', 'amount'];
  const START_DATE_KEYS = [
    'baslangic_tarihi',
    'start_date',
    'work_start_date',
    'sozlesme_tarihi',
    'contract_date'
  ];
  const END_DATE_KEYS = ['bitis_tarihi', 'end_date', 'finish_date', 'expiry_date'];

  const DATE_KEYS = [
    'date',
    'payment_date',
    'paid_at',
    'paid_date',
    'hakedis_tarihi',
    'odeme_tarihi',
    'onay_tarihi',
    'kayit_tarihi',
    'islem_tarihi',
    'approval_date',
    'approved_at',
    'invoice_date',
    'issue_date',
    'transaction_date',
    'period_date',
    'donem_tarihi',
    'tarih'
  ];

  const AMOUNT_KEYS = [
    'amount',
    'net_amount',
    'payment_amount',
    'hakedis_tutari',
    'odenen_tutar',
    'net_tutar',
    'tutar',
    'gross_amount',
    'total'
  ];

  const CONTRACT_ID_KEYS = [
    'contract_id',
    'sozlesme_id',
    'work_id',
    'contract_uuid',
    'agreement_id'
  ];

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

  function getSupabaseClient() {
    return (
      window.supabaseClient ||
      window.supabase ||
      window.sb ||
      window.KKYSupabase?.client ||
      null
    );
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

  function pickFirst(obj, keys) {
    if (!obj || typeof obj !== 'object') return null;
    for (const k of keys) {
      if (obj[k] != null && String(obj[k]).trim() !== '') return obj[k];
    }
    return null;
  }

  function parseJsonArray(val) {
    if (Array.isArray(val)) return val;
    if (typeof val === 'string' && val.trim().startsWith('[')) {
      try {
        const parsed = JSON.parse(val);
        return Array.isArray(parsed) ? parsed : [];
      } catch (_) {}
    }
    return [];
  }

  function readCellValue(td) {
    if (!td) return '';
    const input = td.querySelector('input, select, textarea');
    if (input && input.value != null && String(input.value).trim() !== '') {
      return String(input.value).trim();
    }
    const datedEl = td.querySelector('[data-date], [data-value]');
    if (datedEl) {
      const v = datedEl.getAttribute('data-date') || datedEl.getAttribute('data-value') || '';
      if (v.trim()) return v.trim();
    }
    const attrVal =
      td.getAttribute('data-date') ||
      td.getAttribute('data-value') ||
      td.dataset?.date ||
      td.dataset?.value ||
      '';
    if (attrVal.trim()) return attrVal.trim();
    return (td.textContent || '').replace(/\s+/g, ' ').trim();
  }

  function cleanPaymentCell(td) {
    const raw = (td?.textContent || '').replace(/\s+/g, ' ').trim();
    const amountMatch = raw.match(/₺\s*[\d.,]+/);
    const countMatch = raw.match(/(\d+)\s*Hakediş/i);
    const amountStr = amountMatch ? amountMatch[0].replace(/\s+/g, '') : '₺0,00';
    return {
      amountStr,
      amountNum: parseMoney(amountStr),
      count: countMatch ? parseInt(countMatch[1], 10) : 0
    };
  }

  function getStorageContracts() {
    for (const storage of [window.localStorage, window.sessionStorage]) {
      if (!storage) continue;
      try {
        const raw = storage.getItem(CONTRACTS_STORAGE_KEY);
        if (!raw) continue;
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed) && parsed.length > 0) return parsed;
        if (Array.isArray(parsed?.contracts) && parsed.contracts.length > 0) return parsed.contracts;
      } catch (_) {}
    }
    return [];
  }

  function getMemoryContracts() {
    const api = window.KKYContracts;
    const globals = [
      window.__KKY_CONTRACTS__,
      window.sozlesmeliIsler,
      window.contractsData,
      window.kkyContracts
    ];
    const candidates = [
      api?.getAll?.(),
      api?.getItems?.(),
      api?.getList?.(),
      api?.list,
      api?.items,
      api?.rows,
      api?.data,
      api?.contracts,
      api?.state?.contracts,
      ...globals
    ];
    const mem = candidates.find((v) => Array.isArray(v) && v.length > 0);
    return mem || getStorageContracts();
  }

  function upsertPaymentSummary(map, key, row, fallbackSeq = 0) {
    if (!key || !row || typeof row !== 'object') return;
    const k = String(key).trim();
    if (!k) return;

    const d = parseDate(pickFirst(row, DATE_KEYS));
    const amt = parseMoney(pickFirst(row, AMOUNT_KEYS));
    const labelNum = parseInt(String(row.label || '').replace(/\D+/g, ''), 10);
    const seq =
      Number(
        pickFirst(row, ['hakedis_no', 'payment_no', 'progress_no', 'sequence', 'order_no', 'no'])
      ) || (Number.isFinite(labelNum) && labelNum > 0 ? labelNum : fallbackSeq || 0);

    if (!d && amt <= 0) return;

    const prev = map.get(k) || {
      latestDate: null,
      latestAmountNum: null,
      latestSeq: 0,
      totalAmountNum: 0,
      count: 0
    };

    prev.count += 1;
    if (amt > 0) prev.totalAmountNum += amt;

    const isNewer =
      (d && (!prev.latestDate || d > prev.latestDate)) ||
      (d && prev.latestDate && d.getTime() === prev.latestDate.getTime() && seq >= prev.latestSeq) ||
      (!d && !prev.latestDate && seq >= prev.latestSeq);

    if (isNewer) {
      if (d) prev.latestDate = d;
      if (seq > 0) prev.latestSeq = seq;
      if (amt > 0) prev.latestAmountNum = amt;
    } else if (prev.latestAmountNum == null && amt > 0) {
      prev.latestAmountNum = amt;
    }

    map.set(k, prev);
  }

  function summarizePaymentsArray(rows) {
    const map = new Map();
    rows.forEach((row, idx) => upsertPaymentSummary(map, 'item', row, idx + 1));
    return map.get('item') || null;
  }

  function extractEmbeddedPaymentInfo(raw) {
    if (!raw) return null;

    const arrays = [
      parseJsonArray(raw.hakedisler),
      parseJsonArray(raw.payments),
      parseJsonArray(raw.progress_payments),
      parseJsonArray(raw.hakedis_list),
      parseJsonArray(raw.hakedis_kayitlari),
      parseJsonArray(raw.installments),
      parseJsonArray(raw.records)
    ];
    const merged = arrays.flat();
    const summary = merged.length ? summarizePaymentsArray(merged) : null;

    const directDate = parseDate(
      pickFirst(raw, [
        'last_payment_date',
        'last_progress_date',
        'last_hakedis_date',
        'son_hakedis_tarihi',
        'son_odeme_tarihi'
      ])
    );
    const directAmount = parseMoney(
      pickFirst(raw, [
        'last_payment_amount',
        'last_progress_amount',
        'last_hakedis_amount',
        'son_hakedis_tutari',
        'son_odeme_tutari'
      ])
    );

    if (summary) {
      return {
        latestDate: summary.latestDate || directDate || null,
        latestAmountNum: summary.latestAmountNum ?? (directAmount > 0 ? directAmount : null),
        totalAmountNum: summary.totalAmountNum || 0,
        count: summary.count || 0
      };
    }

    if (directDate || directAmount > 0) {
      return {
        latestDate: directDate || null,
        latestAmountNum: directAmount > 0 ? directAmount : null,
        totalAmountNum: directAmount > 0 ? directAmount : 0,
        count: directDate || directAmount > 0 ? 1 : 0
      };
    }

    return null;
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

  async function safeSelectAll(client, table) {
    if (!table || failedTables.has(table)) return null;
    try {
      const { data, error, status } = await client.from(table).select('*');
      if (error || (status && status >= 400)) {
        failedTables.add(table);
        return null;
      }
      return Array.isArray(data) ? data : null;
    } catch (_) {
      failedTables.add(table);
      return null;
    }
  }

  async function fetchRemoteData(force = false) {
    const hasPopulatedCache =
      remoteCache &&
      (remoteCache.contractsById.size > 0 || remoteCache.paymentsMap.size > 0);

    if (!force && hasPopulatedCache && Date.now() - remoteFetchedAt < 5000) {
      return remoteCache;
    }

    const contractsById = new Map();
    const contractsByName = new Map();
    const paymentsMap = new Map();

    const storageList = getStorageContracts();
    storageList.forEach((row, idx) => {
      if (!row || typeof row !== 'object') return;
      if (row.id != null) contractsById.set(String(row.id), row);
      const n = normText(pickFirst(row, NAME_KEYS));
      if (n) contractsByName.set(n, row);
      const emb = extractEmbeddedPaymentInfo(row);
      if (emb) {
        if (row.id != null) paymentsMap.set(`id:${row.id}`, emb);
        if (n) paymentsMap.set(`name:${n}`, emb);
      }
      const cid = pickFirst(row, CONTRACT_ID_KEYS);
      if (cid) upsertPaymentSummary(paymentsMap, `id:${cid}`, row, idx + 1);
    });

    if (typeof window.KKYDb?.getContracts === 'function') {
      try {
        const list = await window.KKYDb.getContracts();
        if (Array.isArray(list)) {
          list.forEach((row) => {
            if (row?.id != null) contractsById.set(String(row.id), row);
            const n = normText(pickFirst(row, NAME_KEYS));
            if (n) contractsByName.set(n, row);
            const emb = extractEmbeddedPaymentInfo(row);
            if (emb) {
              if (row?.id != null) paymentsMap.set(`id:${row.id}`, emb);
              if (n) paymentsMap.set(`name:${n}`, emb);
            }
          });
        }
      } catch (_) {}
    }

    const client = getSupabaseClient();
    if (client?.from && (ENABLE_REMOTE_TABLE_PROBE || preferredContractTable || preferredPayTable)) {
      const contractTables = preferredContractTable
        ? [preferredContractTable]
        : CONTRACT_TABLE_CANDIDATES;

      for (const table of contractTables) {
        const data = await safeSelectAll(client, table);
        if (data && data.length) {
          preferredContractTable = table;
          data.forEach((row) => {
            if (row?.id != null) contractsById.set(String(row.id), row);
            const n = normText(pickFirst(row, NAME_KEYS));
            if (n) contractsByName.set(n, row);
            const emb = extractEmbeddedPaymentInfo(row);
            if (emb) {
              if (row?.id != null) paymentsMap.set(`id:${row.id}`, emb);
              if (n) paymentsMap.set(`name:${n}`, emb);
            }
          });
          break;
        }
      }

      if (ENABLE_PAYMENT_TABLE_PROBE || preferredPayTable) {
        const payTables = preferredPayTable
          ? [preferredPayTable]
          : PAYMENT_TABLE_CANDIDATES;

        for (const table of payTables) {
          const data = await safeSelectAll(client, table);
          if (data && data.length) {
            preferredPayTable = table;
            data.forEach((row, idx) => {
              const cid = pickFirst(row, CONTRACT_ID_KEYS);
              const cname = pickFirst(row, ['contract_name', 'work_name', 'is_adi', 'name', 'isin_adi']);
              if (cid) upsertPaymentSummary(paymentsMap, `id:${cid}`, row, idx + 1);
              if (cname) upsertPaymentSummary(paymentsMap, `name:${normText(cname)}`, row, idx + 1);
            });
            break;
          }
        }
      }
    }

    remoteCache = { contractsById, contractsByName, paymentsMap };
    remoteFetchedAt = Date.now();
    return remoteCache;
  }

  function findHeaderIndex(headers, patterns, fallbackIdx) {
    const idx = headers.findIndex((h) => patterns.some((p) => h.includes(p)));
    return idx >= 0 ? idx : fallbackIdx;
  }

  function findContractMatch(contract, remote, memList) {
    const targetId = contract?.id != null ? String(contract.id) : '';
    if (targetId && remote?.contractsById?.has(targetId)) {
      return remote.contractsById.get(targetId);
    }

    const nName = contract?.normName || '';
    if (nName && remote?.contractsByName?.has(nName)) {
      return remote.contractsByName.get(nName);
    }

    const prefix = nName.slice(0, 24);
    if (prefix.length >= 12) {
      for (const [k, row] of remote?.contractsByName || []) {
        if (k.startsWith(prefix) || nName.startsWith(k.slice(0, 24))) {
          return row;
        }
      }
    }

    return (
      memList.find((r) => targetId && String(r?.id) === targetId) ||
      memList.find((r) => {
        const rn = normText(pickFirst(r, NAME_KEYS));
        return (
          rn &&
          (rn === nName ||
            (prefix.length >= 12 && (rn.startsWith(prefix) || nName.startsWith(rn.slice(0, 24)))))
        );
      }) ||
      null
    );
  }

  function getContractsData(remote) {
    const memList = getMemoryContracts();
    const byName = new Map();
    memList.forEach((item) => {
      const name = normText(pickFirst(item, NAME_KEYS));
      if (name) byName.set(name, item);
    });

    const section = document.getElementById('contractsTableSection');
    const domRows = section ? [...section.querySelectorAll('tbody tr')] : [];
    const headers = section
      ? [...section.querySelectorAll('thead th')].map((th) => normText(th.textContent))
      : [];

    const idxOrder = findHeaderIndex(headers, ['sıra', 'no'], 0);
    const idxName = findHeaderIndex(headers, ['işin adı', 'sözleşme adı', 'ad'], 1);
    const idxContractor = findHeaderIndex(headers, ['yüklenici', 'firma'], 2);
    const idxAmount = findHeaderIndex(headers, ['sözleşme tutarı', 'tutar'], 3);
    const idxDuration = findHeaderIndex(headers, ['süresi', 'süre'], 4);
    const idxContractDate = findHeaderIndex(headers, ['sözleşme tarihi'], 5);
    const idxStart = findHeaderIndex(headers, ['başlangıç'], 6);
    const idxEnd = findHeaderIndex(headers, ['bitiş'], 7);
    const idxPaid = findHeaderIndex(headers, ['ödenen', 'hakediş'], 8);

    if (domRows.length > 0) {
      return domRows
        .map((tr, i) => {
          const tds = [...tr.querySelectorAll('td')];
          if (tds.length < 4) return null;

          const orderRaw = readCellValue(tds[idxOrder]);
          const orderNo = /^\d+$/.test(orderRaw) ? parseInt(orderRaw, 10) : i + 1;
          const name = readCellValue(tds[idxName]) || '-';
          const normName = normText(name);

          const rowId =
            tr.dataset?.id ||
            tr.dataset?.contractId ||
            tr.querySelector('[data-id],[data-contract-id]')?.getAttribute('data-id') ||
            null;

          const memRaw =
            (rowId ? memList.find((m) => String(m.id) === String(rowId)) : null) ||
            byName.get(normName) ||
            memList[i] ||
            null;

          const dbRaw = findContractMatch(
            { id: rowId || memRaw?.id || null, normName },
            remote,
            memList
          );

          const raw = dbRaw || memRaw || null;

          const startDate =
            parseDate(pickFirst(raw, START_DATE_KEYS)) ||
            parseDate(readCellValue(tds[idxStart])) ||
            parseDate(readCellValue(tds[idxContractDate]));

          const endDate =
            parseDate(pickFirst(raw, END_DATE_KEYS)) ||
            parseDate(readCellValue(tds[idxEnd]));

          const rawAmountNum = parseMoney(pickFirst(raw, AMOUNT_TOTAL_KEYS));
          const contractAmountStr =
            readCellValue(tds[idxAmount]) ||
            (rawAmountNum > 0 ? formatMoneyCompact(rawAmountNum) : '-');
          const contractAmountNum = parseMoney(contractAmountStr) || rawAmountNum;

          const paidInfo = cleanPaymentCell(tds[idxPaid]);
          const paidAmountNum =
            paidInfo.amountNum || parseMoney(pickFirst(raw, ['paid_amount', 'total_paid', 'odenen_tutar']));
          const paidPct =
            contractAmountNum > 0
              ? Math.max(0, Math.min(100, Math.round((paidAmountNum / contractAmountNum) * 100)))
              : 0;

          return {
            id: rowId || raw?.id || null,
            normName,
            orderNo,
            name: pickFirst(raw, NAME_KEYS) || name,
            contractor: pickFirst(raw, CONTRACTOR_KEYS) || readCellValue(tds[idxContractor]) || '-',
            duration: pickFirst(raw, DURATION_KEYS) || readCellValue(tds[idxDuration]) || '',
            startDate,
            endDate,
            diffDays: endDate ? diffDaysFromToday(endDate) : null,
            contractAmountStr,
            contractAmountNum,
            paidAmountNum,
            paidCount: paidInfo.count,
            paidPct,
            embeddedPay:
              extractEmbeddedPaymentInfo(dbRaw) || extractEmbeddedPaymentInfo(memRaw)
          };
        })
        .filter(Boolean);
    }

    return memList.map((memRaw, i) => {
      const name = pickFirst(memRaw, NAME_KEYS) || '-';
      const normName = normText(name);
      const dbRaw = findContractMatch({ id: memRaw?.id || null, normName }, remote, memList);
      const raw = dbRaw || memRaw;

      const startDate = parseDate(pickFirst(raw, START_DATE_KEYS));
      const endDate = parseDate(pickFirst(raw, END_DATE_KEYS));
      const contractAmountNum = parseMoney(pickFirst(raw, AMOUNT_TOTAL_KEYS));
      const emb = extractEmbeddedPaymentInfo(dbRaw) || extractEmbeddedPaymentInfo(memRaw);
      const paidAmountNum =
        parseMoney(pickFirst(raw, ['paid_amount', 'total_paid', 'odenen_tutar'])) ||
        emb?.totalAmountNum ||
        0;
      const paidPct =
        contractAmountNum > 0
          ? Math.max(0, Math.min(100, Math.round((paidAmountNum / contractAmountNum) * 100)))
          : 0;

      return {
        id: raw?.id || null,
        normName,
        orderNo: i + 1,
        name,
        contractor: pickFirst(raw, CONTRACTOR_KEYS) || '-',
        duration: pickFirst(raw, DURATION_KEYS) || '',
        startDate,
        endDate,
        diffDays: endDate ? diffDaysFromToday(endDate) : null,
        contractAmountStr: formatMoneyCompact(contractAmountNum),
        contractAmountNum,
        paidAmountNum,
        paidCount: emb?.count || 0,
        paidPct,
        embeddedPay: emb
      };
    });
  }

  function resolvePaymentForContract(contract, remote) {
    const memList = getMemoryContracts();
    const matchedRaw = findContractMatch(contract, remote, memList);
    const matchedId = matchedRaw?.id != null ? String(matchedRaw.id) : contract.id;

    const dbTablePay =
      (matchedId ? remote?.paymentsMap?.get(`id:${matchedId}`) : null) ||
      (contract.normName ? remote?.paymentsMap?.get(`name:${contract.normName}`) : null) ||
      null;

    const emb = extractEmbeddedPaymentInfo(matchedRaw) || contract.embeddedPay || null;
    const modalFallback = contract.normName ? modalPaymentCache.get(contract.normName) : null;

    const latestDate =
      emb?.latestDate ||
      dbTablePay?.latestDate ||
      modalFallback?.latestDate ||
      null;

    const latestAmountNum =
      emb?.latestAmountNum ??
      dbTablePay?.latestAmountNum ??
      modalFallback?.latestAmountNum ??
      null;

    const totalPaidAmountNum =
      emb?.totalAmountNum ||
      dbTablePay?.totalAmountNum ||
      modalFallback?.totalAmountNum ||
      contract.paidAmountNum ||
      0;

    const count =
      emb?.count || dbTablePay?.count || contract.paidCount || modalFallback?.count || 0;

    return { latestDate, latestAmountNum, totalPaidAmountNum, count };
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

  async function render(forceRefresh = false) {
    const section = document.getElementById('overviewContractsSummary');
    if (!section) return;

    const myToken = ++renderToken;
    const remote = await fetchRemoteData(forceRefresh);
    if (myToken !== renderToken) return;

    const items = [...getContractsData(remote)];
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

    const enriched = items.map((c) => ({
      contract: c,
      pay: resolvePaymentForContract(c, remote)
    }));

    const missingPayDates = enriched.some((x) => !x.pay.latestDate);
    if (missingPayDates && (!remote?.contractsById?.size || !getSupabaseClient()?.from)) {
      clearTimeout(retryTimer);
      retryTimer = setTimeout(() => {
        failedTables.clear();
        remoteCache = null;
        render(true);
      }, 650);
    }

    const totalCount = enriched.length;
    const criticalCount = enriched.filter(
      (x) => x.contract.diffDays != null && x.contract.diffDays >= 0 && x.contract.diffDays <= 30
    ).length;
    const overdueCount = enriched.filter(
      (x) => x.contract.diffDays != null && x.contract.diffDays < 0
    ).length;
    const totalPaid = enriched.reduce((sum, x) => sum + (x.pay.totalPaidAmountNum || 0), 0);
    const totalContract = enriched.reduce((sum, x) => sum + (x.contract.contractAmountNum || 0), 0);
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

    if (!enriched.length) {
      section.innerHTML =
        headerHtml +
        '<div class="py-10 text-center text-sm text-slate-400">Kayıtlı sözleşmeli iş bulunamadı.</div>';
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
          <div class="text-sm font-extrabold text-emerald-800 tabular-nums mt-1 truncate" title="${esc(formatMoneyCompact(totalPaid))}">
            ${esc(formatMoneyCompact(totalPaid))}
          </div>
        </div>
      </div>
    `;

    const cardsHtml = enriched
      .map(({ contract: c, pay }) => {
        const theme = getUrgencyTheme(c);

        const payDateText = pay.latestDate ? formatDateTR(pay.latestDate) : 'Tarih girilmemiş';
        const payDateSub =
          pay.latestAmountNum != null
            ? `Son hakediş: ${formatMoneyCompact(pay.latestAmountNum)}`
            : pay.count > 0
              ? `${pay.count} hakediş kaydı`
              : 'Hakediş kaydı yok';

        const totalPaidText = formatMoneyExact(pay.totalPaidAmountNum);
        const totalPaidSub = `Toplamın %${c.paidPct}'i`;

        const endLabel = c.endDate
          ? `Bitiş: ${formatDateTR(c.endDate)}`
          : c.duration
            ? `Süre: ${c.duration} · Bitiş girilmemiş`
            : 'Bitiş tarihi girilmemiş';

        const startLabel = c.startDate ? `Başl: ${formatDateTR(c.startDate)}` : '';

        return `
          <div class="rounded-2xl border border-slate-200 border-l-4 ${theme.border} bg-white hover:shadow-md hover:border-indigo-200 transition p-4 flex flex-col justify-between gap-3">
            <div class="flex items-start justify-between gap-3">
              <div class="flex items-start gap-3 min-w-0">
                <div class="w-8 h-8 rounded-xl ${theme.rankBg} font-extrabold text-sm flex items-center justify-center shrink-0 tabular-nums">
                  ${esc(c.orderNo)}
                </div>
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
                <span class="truncate">${esc(startLabel || (c.duration ? `Süre: ${c.duration}` : 'Zaman İlerlemesi'))}</span>
                <span class="font-medium text-slate-700 whitespace-nowrap">${esc(endLabel)}</span>
              </div>
              <div class="w-full h-2 bg-slate-100 rounded-full overflow-hidden">
                <div class="h-full ${theme.barCls} rounded-full transition-all duration-300" style="width:${theme.elapsedPct}%"></div>
              </div>
            </div>

            <div class="grid grid-cols-2 gap-2.5 pt-2.5 border-t border-slate-100">
              <div class="rounded-xl bg-slate-50 px-3 py-2 flex flex-col justify-center">
                <div class="text-[10px] font-semibold text-slate-500 mb-0.5">Son Hakediş Tarihi</div>
                <div class="text-xs font-bold ${pay.latestDate ? 'text-slate-900' : 'text-slate-500'} tabular-nums truncate">
                  ${esc(payDateText)}
                </div>
                <div class="text-[10px] text-slate-400 mt-0.5 truncate">${esc(payDateSub)}</div>
              </div>

              <div class="rounded-xl bg-slate-50 px-3 py-2 flex flex-col justify-center">
                <div class="text-[10px] font-semibold text-slate-500 mb-0.5">Toplam Ödenen Hakediş Tutarı</div>
                <div class="text-xs font-bold text-indigo-700 tabular-nums truncate" title="${esc(totalPaidText)}">
                  ${esc(totalPaidText)}
                </div>
                <div class="text-[10px] text-slate-400 mt-0.5 truncate">${esc(totalPaidSub)}</div>
              </div>
            </div>
          </div>
        `;
      })
      .join('');

    section.innerHTML = `${headerHtml}${kpiHtml}<div class="grid grid-cols-1 md:grid-cols-2 gap-4">${cardsHtml}</div>`;
  }

  function scheduleRender(forceRefresh = false) {
    clearTimeout(renderTimer);
    renderTimer = setTimeout(() => render(forceRefresh), 60);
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
    const map = new Map();
    (rows.length ? rows : [listEl]).forEach((r, idx) => {
      const dateInp = r.querySelector('input[type="date"]');
      const amtInp = r.querySelector('input[type="number"]');
      const d = dateInp ? parseDate(dateInp.value) : null;
      const amt = amtInp ? parseMoney(amtInp.value) : 0;
      if (d || amt > 0) upsertPaymentSummary(map, 'm', { date: d, amount: amt }, idx + 1);
    });

    const summary = map.get('m');
    if (summary && (summary.latestDate || summary.totalAmountNum > 0)) {
      modalPaymentCache.set(activeModalContractName, summary);
      persistModalFallbackCache();
      render(false);
    }
  }

  function scheduleHarvestModal() {
    clearTimeout(harvestTimer);
    harvestTimer = setTimeout(harvestModalPayments, 120);
  }

  function hookPaymentsModal() {
    if (typeof window.openPaymentsModal === 'function' && !window.openPaymentsModal.__ovHooked) {
      const origOpen = window.openPaymentsModal;
      const hooked = (...args) => {
        const out = origOpen.apply(window, args);
        [100, 350, 850].forEach((ms) => setTimeout(harvestModalPayments, ms));
        return out;
      };
      hooked.__ovHooked = true;
      window.openPaymentsModal = hooked;
    }

    if (typeof window.updatePaymentField === 'function' && !window.updatePaymentField.__ovHooked) {
      const origUpdate = window.updatePaymentField;
      const hookedUpdate = (...args) => {
        const out = origUpdate.apply(window, args);
        scheduleHarvestModal();
        return out;
      };
      hookedUpdate.__ovHooked = true;
      window.updatePaymentField = hookedUpdate;
    }
  }

  function observeContractsTable() {
    const target = document.querySelector('#contractsTableSection tbody');
    if (!target || target.dataset.ovObserved === '1') return;
    target.dataset.ovObserved = '1';
    new MutationObserver(() => scheduleRender(false)).observe(target, {
      childList: true,
      subtree: true
    });
  }

  document.addEventListener('click', (e) => {
    const sortBtn = e.target.closest('[data-ov-sort]');
    if (sortBtn) {
      sortMode = sortBtn.dataset.ovSort === 'days' ? 'days' : 'order';
      render(false);
      return;
    }

    if (e.target.closest('#paymentsModal button')) {
      [150, 500, 1100].forEach((ms) =>
        setTimeout(() => {
          harvestModalPayments();
          failedTables.clear();
          remoteCache = null;
          render(true);
        }, ms)
      );
    }

    if (e.target.closest('[data-nav-contracts]')) {
      document.getElementById('kkyOverviewSection')?.classList.add('hidden');
      document.getElementById('contractsStatsSection')?.classList.remove('hidden');
      document.getElementById('contractsTableSection')?.classList.remove('hidden');
    }
  });

  document.addEventListener('visibilitychange', () => {
    if (!document.hidden) {
      failedTables.clear();
      remoteCache = null;
      scheduleRender(true);
    }
  });

  window.addEventListener('focus', () => {
    failedTables.clear();
    remoteCache = null;
    scheduleRender(true);
  });

  window.addEventListener('hashchange', () => {
    failedTables.clear();
    remoteCache = null;
    scheduleRender(true);
  });

  window.addEventListener('storage', (e) => {
    if (e.key === CONTRACTS_STORAGE_KEY || e.key === MODAL_PAY_STORAGE_KEY) {
      failedTables.clear();
      remoteCache = null;
      restoreModalFallbackCache();
      scheduleRender(true);
    }
  });

  ['data:loaded', 'data:changed', 'payments:loaded', 'payments:changed', 'hakedis:changed'].forEach((ev) => {
    window.KKYBus?.on?.(ev, (p) => {
      if (!p?.module || p.module === 'contracts' || p.module === 'payments' || p.module === 'hakedis') {
        failedTables.clear();
        remoteCache = null;
        scheduleRender(true);
      }
    });
  });

  window.KKYOverviewContracts = Object.freeze({
    refresh: () => {
      failedTables.clear();
      remoteCache = null;
      scheduleRender(true);
    },
    setContractTable: (tableName) => {
      preferredContractTable = tableName || null;
      failedTables.delete(tableName);
      remoteCache = null;
      scheduleRender(true);
    },
    setPaymentsTable: (tableName) => {
      preferredPayTable = tableName || null;
      failedTables.delete(tableName);
      remoteCache = null;
      scheduleRender(true);
    }
  });

  restoreModalFallbackCache();

  document.addEventListener('DOMContentLoaded', () => {
    hookPaymentsModal();
    observeContractsTable();
    scheduleRender(true);
  });

  [400, 1400, 2600].forEach((ms) =>
    setTimeout(() => {
      hookPaymentsModal();
      observeContractsTable();
      render(true);
    }, ms)
  );
})();
