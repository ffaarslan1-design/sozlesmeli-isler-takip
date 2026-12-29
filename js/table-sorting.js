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
  let isSorting = false;
  let scanTimer = null;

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
        th.setAttribute('aria-sort', dir === 'asc' ? 'ascending' : 'descending');
      } else {
        ind.textContent = '⇅';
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

  function sortTable(table, cfg, tableKey, colIdx) {
    const tbody = table.tBodies[0];
    if (!tbody) return;
    const rows = [...tbody.rows];
    if (rows.length < 2) return;

    const prev = state.get(tableKey) || { col: -1, dir: 'desc' };
    const dir = prev.col === colIdx && prev.dir === 'asc' ? 'desc' : 'asc';
    state.set(tableKey, { col: colIdx, dir });

    rows.sort((ra, rb) => compareValues(getCellValue(ra, colIdx), getCellValue(rb, colIdx), dir));

    const frag = document.createDocumentFragment();
    rows.forEach((tr, i) => {
      if (cfg.keepFirstOrder && tr.cells[0] && /^\d+$/.test(tr.cells[0].textContent.trim())) {
        tr.cells[0].textContent = String(i + 1);
      }
      frag.appendChild(tr);
    });

    isSorting = true;
    try {
      tbody.appendChild(frag);
      updateIndicators(table, colIdx, dir);
    } finally {
      setTimeout(() => {
        isSorting = false;
      }, 60);
    }

    if (cfg.id === 'contracts') {
      window.KKYOverviewContracts?.refresh?.();
    }
  }

  function enhanceTable(table, cfg, globalIdx) {
    const thead = table.tHead;
    if (!thead) return;
    const headerRow = thead.rows[thead.rows.length - 1];
    if (!headerRow) return;

    const tableKey = getActiveModuleKey(table, cfg, globalIdx);
    const saved = state.get(tableKey);

    if (thead.dataset.kkySortReady === '1' && headerRow.querySelector('.kky-sort-ind')) {
      if (saved && saved.col >= 0) {
        updateIndicators(table, saved.col, saved.dir);
      }
      return;
    }

    thead.dataset.kkySortReady = '1';

    [...headerRow.cells].forEach((th, idx) => {
      const label = (th.textContent || '').replace(/\s+/g, ' ').trim().toLocaleLowerCase('tr-TR');
      if (!label || label === '#' || /işlem|aksiyon|detay|sil|düzenle/.test(label)) return;

      th.dataset.sortCol = String(idx);
      th.style.cursor = 'pointer';
      th.style.userSelect = 'none';
      th.setAttribute('aria-sort', 'none');

      if (!th.querySelector('.kky-sort-ind')) {
        const ind = document.createElement('span');
        ind.className = 'kky-sort-ind';
        ind.textContent = '⇅';
        ind.style.cssText = 'margin-left:6px;font-size:10px;opacity:0.55;';
        th.appendChild(ind);
      }

      if (th.dataset.kkySortBound !== '1') {
        th.dataset.kkySortBound = '1';
        th.addEventListener('click', () => sortTable(table, cfg, tableKey, idx));
      }
    });

    renumberRows(table, cfg);
  }

  function scan() {
    if (isSorting) return;
    const allTables = [...document.querySelectorAll('table')];
    TABLE_CONFIGS.forEach((cfg) => {
      document.querySelectorAll(cfg.selector).forEach((table) => {
        enhanceTable(table, cfg, allTables.indexOf(table));
      });
    });
  }

  function scheduleScan() {
    if (isSorting) return;
    clearTimeout(scanTimer);
    scanTimer = setTimeout(scan, 120);
  }

  document.addEventListener('DOMContentLoaded', scan);
  new MutationObserver((mutations) => {
    if (isSorting) return;
    const onlySortInd = mutations.every((m) =>
      [...m.addedNodes, ...m.removedNodes].every(
        (n) => n.nodeType === 1 && n.classList?.contains('kky-sort-ind')
      )
    );
    if (!onlySortInd) scheduleScan();
  }).observe(document.body || document.documentElement, { childList: true, subtree: true });
  setTimeout(scan, 400);

  window.KKYTableSorting = Object.freeze({ refresh: scan });
})();
```[cite: 3]

Kaydedip **Ctrl + Shift + R** ile yeniledikten sonra **Uygulamalar** sekmesinde bir başlığa tıklayıp sıranın geri dönmediğini kontrol edebilirsin.
