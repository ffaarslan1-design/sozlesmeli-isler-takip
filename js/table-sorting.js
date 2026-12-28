(function () {
  'use strict';

  const TABLE_CONFIGS = [
    { selector: '#contractsTableSection table', id: 'contracts', keepFirstOrder: true },
    { selector: '#personnelTableSection table, #personelTableSection table, [data-module="personnel"] table', id: 'personnel', keepFirstOrder: false },
    { selector: '#integrationsTableSection table, #entegrasyonlarTableSection table, [data-module="integrations"] table', id: 'integrations', keepFirstOrder: false }
  ];

  const state = new Map();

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

  function sortTable(table, cfg, colIdx) {
    const tbody = table.tBodies[0];
    if (!tbody) return;
    const rows = [...tbody.rows];
    if (rows.length < 2) return;

    const key = cfg.id;
    const prev = state.get(key) || { col: -1, dir: 'desc' };
    const dir = prev.col === colIdx && prev.dir === 'asc' ? 'desc' : 'asc';
    state.set(key, { col: colIdx, dir });

    rows.sort((ra, rb) => compareValues(getCellValue(ra, colIdx), getCellValue(rb, colIdx), dir));

    const frag = document.createDocumentFragment();
    rows.forEach((tr, i) => {
      if (cfg.keepFirstOrder && tr.cells[0] && /^\d+$/.test(tr.cells[0].textContent.trim())) {
        tr.cells[0].textContent = String(i + 1);
      }
      frag.appendChild(tr);
    });
    tbody.appendChild(frag);
    updateIndicators(table, colIdx, dir);
  }

  function enhanceTable(table, cfg) {
    const thead = table.tHead;
    if (!thead || thead.dataset.kkySortReady === '1') return;
    const headerRow = thead.rows[thead.rows.length - 1];
    if (!headerRow) return;

    thead.dataset.kkySortReady = '1';
    [...headerRow.cells].forEach((th, idx) => {
      const label = (th.textContent || '').replace(/\s+/g, ' ').trim().toLocaleLowerCase('tr-TR');
      if (!label || /işlem|aksiyon|detay|sil|düzenle/.test(label)) return;

      th.dataset.sortCol = String(idx);
      th.style.cursor = 'pointer';
      th.style.userSelect = 'none';
      th.setAttribute('aria-sort', 'none');

      const ind = document.createElement('span');
      ind.className = 'kky-sort-ind';
      ind.textContent = '⇅';
      ind.style.cssText = 'margin-left:6px;font-size:10px;opacity:0.55;';
      th.appendChild(ind);

      th.addEventListener('click', () => sortTable(table, cfg, idx));
    });
  }

  function scan() {
    TABLE_CONFIGS.forEach((cfg) => {
      document.querySelectorAll(cfg.selector).forEach((table) => enhanceTable(table, cfg));
    });
  }

  document.addEventListener('DOMContentLoaded', scan);
  new MutationObserver(scan).observe(document.body || document.documentElement, { childList: true, subtree: true });
  setTimeout(scan, 400);

  window.KKYTableSorting = Object.freeze({ refresh: scan });
})();
