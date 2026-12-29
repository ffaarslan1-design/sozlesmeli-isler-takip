(function () {
  'use strict';

  const TABLE_CONFIGS = [
    {
      selector: [
        '#contractsTableSection table',
        '[id*="contract"] table',
        '[id*="sozlesme"] table',
        '[data-module="contracts"] table'
      ].join(', '),
      id: 'contracts',
      keepFirstOrder: true
    },
    {
      selector: [
        '#moduleWorkspace table',
        '#personnelTableSection table',
        '#personelTableSection table',
        '[id*="personnel"] table',
        '[id*="personel"] table',
        '[data-module="personnel"] table',
        '[data-module="personel"] table'
      ].join(', '),
      id: 'module-workspace',
      keepFirstOrder: true
    },
    {
      selector: [
        '#integrationsTableSection table',
        '#entegrasyonlarTableSection table',
        '[id*="integrat"] table',
        '[id*="entegrasyon"] table',
        '[data-module="integrations"] table',
        '[data-module="entegrasyonlar"] table'
      ].join(', '),
      id: 'integrations',
      keepFirstOrder: true
    }
  ];

  const state = new Map();
  let observer = null;
  let paused = false;
  let scanTimer = null;

  function withObserverPaused(fn) {
    paused = true;
    observer?.disconnect();
    try {
      return fn();
    } finally {
      setTimeout(() => {
        paused = false;
        if (document.body && observer) {
          observer.observe(document.body, { childList: true, subtree: true });
        }
      }, 80);
    }
  }

  function getActiveModuleKey(table, cfg, globalIdx) {
    if (cfg.id === 'module-workspace') {
      const title = (document.getElementById('moduleWorkspaceTitle')?.textContent || '').trim();
      return `ws:${title || globalIdx}`;
    }
    return table.id || `${cfg.id}-${globalIdx}`;
  }

  function parseNum(text) {
    const clean = String(text || '').replace(/\s+/g, ' ').trim();
    if (!clean || clean === '-') return null;
    const m = clean.match(/([+-]?\d[\d.]*,\d{1,2}|[+-]?\d[\d.]*)/);
    if (!m) return null;
    const raw = m[1];
    const norm = raw.includes(',') ? raw.replace(/\./g, '').replace(',', '.') : raw.replace(/,/g, '');
    const n = parseFloat(norm);
    return Number.isFinite(n) ? n : null;
  }

  function parseDateVal(text) {
    const clean = String(text || '').replace(/\s+/g, ' ').trim();
    if (!clean || clean === '-') return null;
    const ymd = clean.match(/^(\d{4})-(\d{2})-(\d{2})/);
    if (ymd) return Date.UTC(+ymd[1], +ymd[2] - 1, +ymd[3]);
    const tr = clean.match(/^(\d{1,2})[./-](\d{1,2})[./-](\d{4})/);
    if (tr) return Date.UTC(+tr[3], +tr[2] - 1, +tr[1]);
    return null;
  }

  function getCellValue(tr, colIdx) {
    const td = tr.children[colIdx];
    if (!td) return '';
    const attr = td.getAttribute('data-sort') || td.dataset?.sort;
    if (attr != null && attr !== '') return attr;
    const inp = td.querySelector('input, select');
    if (inp && inp.type === 'checkbox') return inp.checked ? '1' : '0';
    if (inp && inp.value != null && inp.value !== '') return String(inp.value);
    return (td.textContent || '').replace(/\s+/g, ' ').trim();
  }

  function compareValues(a, b, dir) {
    const mul = dir === 'desc' ? -1 : 1;
    const da = parseDateVal(a);
    const db = parseDateVal(b);
    if (da != null && db != null) return (da - db) * mul;

    const na = /[₺$€%]/.test(a) || /^[\d.,\s+-]+$/.test(a) ? parseNum(a) : null;
    const nb = /[₺$€%]/.test(b) || /^[\d.,\s+-]+$/.test(b) ? parseNum(b) : null;
    if (na != null && nb != null) return (na - nb) * mul;

    if (!a && !b) return 0;
    if (!a) return 1;
    if (!b) return -1;
    return a.localeCompare(b, 'tr-TR', { numeric: true, sensitivity: 'base' }) * mul;
  }

  function updateIndicators(table, activeCol, dir) {
    table.querySelectorAll('thead th[data-sort-col]').forEach((th) => {
      const idx = Number(th.dataset.sortCol);
      const ind = th.querySelector('.kky-sort-ind');
      if (!ind) return;
      if (idx === activeCol) {
        ind.textContent = dir === 'asc' ? '▲' : '▼';
        ind.style.opacity = '1';
        th.setAttribute('aria-sort', dir === 'asc' ? 'ascending' : 'descending');
      } else {
        ind.textContent = '⇅';
        ind.style.opacity = '0.55';
        th.setAttribute('aria-sort', 'none');
      }
    });
  }

  function renumberRows(table, cfg) {
    if (!cfg.keepFirstOrder) return;
    const tbody = table.tBodies[0];
    if (!tbody) return;
    [...tbody.rows].forEach((tr, i) => {
      if (tr.cells[0] && /^\d+$/.test(tr.cells[0].textContent.trim())) {
        tr.cells[0].textContent = String(i + 1);
      }
    });
  }

  function applySort(table, cfg, tableKey, colIdx, dir, shouldRefreshOverview) {
    const tbody = table.tBodies[0];
    if (!tbody) return;
    const rows = [...tbody.rows];
    if (rows.length < 2) return;

    rows.sort((ra, rb) => compareValues(getCellValue(ra, colIdx), getCellValue(rb, colIdx), dir));

    const frag = document.createDocumentFragment();
    rows.forEach((tr, i) => {
      if (cfg.keepFirstOrder && tr.cells[0] && /^\d+$/.test(tr.cells[0].textContent.trim())) {
        tr.cells[0].textContent = String(i + 1);
      }
      frag.appendChild(tr);
    });

    withObserverPaused(() => {
      tbody.appendChild(frag);
      updateIndicators(table, colIdx, dir);
    });

    if (shouldRefreshOverview && cfg.id === 'contracts') {
      window.KKYOverviewContracts?.refresh?.();
    }
  }

  function onHeaderClick(table, cfg, tableKey, colIdx) {
    const prev = state.get(tableKey) || { col: -1, dir: 'desc' };
    const dir = prev.col === colIdx && prev.dir === 'asc' ? 'desc' : 'asc';
    state.set(tableKey, { col: colIdx, dir });
    applySort(table, cfg, tableKey, colIdx, dir, true);
  }

  function enhanceTable(table, cfg, globalIdx) {
    const thead = table.tHead || table.querySelector('thead');
    if (!thead) return;
    const headerRow = thead.rows[thead.rows.length - 1];
    if (!headerRow) return;

    const tableKey = getActiveModuleKey(table, cfg, globalIdx);
    const saved = state.get(tableKey);

    withObserverPaused(() => {
      [...headerRow.cells].forEach((th, idx) => {
        const rawLabel = (th.textContent || '')
          .replace(/[⇅▲▼]/g, '')
          .replace(/\s+/g, ' ')
          .trim()
          .toLocaleLowerCase('tr-TR');

        if (!rawLabel || rawLabel === '#' || /işlem|aksiyon|detay|sil|düzenle/.test(rawLabel)) return;

        th.dataset.sortCol = String(idx);
        th.style.cursor = 'pointer';
        th.style.userSelect = 'none';
        if (!th.getAttribute('aria-sort')) th.setAttribute('aria-sort', 'none');

        let ind = th.querySelector('.kky-sort-ind');
        if (!ind) {
          ind = document.createElement('span');
          ind.className = 'kky-sort-ind';
          ind.textContent = '⇅';
          ind.style.cssText = 'margin-left:6px;font-size:10px;opacity:0.55;';
          th.appendChild(ind);
        }

        if (th.dataset.kkySortBound !== '1') {
          th.dataset.kkySortBound = '1';
          th.addEventListener('click', () => onHeaderClick(table, cfg, tableKey, idx));
        }
      });

      if (saved && saved.col >= 0) {
        updateIndicators(table, saved.col, saved.dir);
      }
      renumberRows(table, cfg);
    });
  }

  function scan() {
    if (paused) return;
    const allTables = [...document.querySelectorAll('table')];
    TABLE_CONFIGS.forEach((cfg) => {
      document.querySelectorAll(cfg.selector).forEach((table) => {
        enhanceTable(table, cfg, allTables.indexOf(table));
      });
    });
  }

  function scheduleScan() {
    if (paused) return;
    clearTimeout(scanTimer);
    scanTimer = setTimeout(scan, 150);
  }

  function startObserver() {
    if (observer || !document.body) return;
    observer = new MutationObserver((mutations) => {
      if (paused) return;
      for (const m of mutations) {
        const nodes = [...m.addedNodes, ...m.removedNodes];
        if (!nodes.length) continue;
        const onlySortInd = nodes.every(
          (n) => n.nodeType === 1 && n.classList?.contains('kky-sort-ind')
        );
        if (!onlySortInd) {
          scheduleScan();
          break;
        }
      }
    });
    observer.observe(document.body, { childList: true, subtree: true });
  }

  document.addEventListener('DOMContentLoaded', () => {
    scan();
    startObserver();
  });

  if (document.body) {
    scan();
    startObserver();
  }
  setTimeout(scan, 400);

  window.KKYTableSorting = Object.freeze({ refresh: scan });
})();
