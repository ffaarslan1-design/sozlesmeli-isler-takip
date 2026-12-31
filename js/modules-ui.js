(function () {
  'use strict';

  const SCHEMAS = {
    personnel: {
      title: 'Personel',
      subtitle: 'Şube personeli ve görev bilgileri',
      columns: ['Ad Soyad', 'Unvan / Görev', 'Modül', 'E-posta', 'Telefon', 'Durum', 'İşlemler'],
      fields: [
        { key: 'full_name', label: 'Ad Soyad *', type: 'text', required: true },
        { key: 'title', label: 'Unvan / Görev', type: 'text' },
        {
          key: 'module',
          label: 'Modül',
          type: 'select',
          options: ['', 'FI/FKYS', 'CO', 'MM/MSKYS', 'SD/İYBS', 'PM/ABYS', 'HR/İKYS', 'BASIS', 'BW/YBS']
        },
        { key: 'email', label: 'E-posta', type: 'text' },
        { key: 'phone', label: 'Telefon', type: 'text' },
        { key: 'status', label: 'Durum', type: 'select', options: ['Aktif', 'İzinli', 'Pasif'] }
      ],
      rowCells: (r) => [
        esc(r.full_name || r.name || '-'),
        esc(r.title || r.role || '-'),
        esc(r.module || '-'),
        esc(r.email || '-'),
        esc(r.phone || '-'),
        statusBadge(r.status || (r.is_active === false ? 'Pasif' : 'Aktif'))
      ]
    },
    applications: {
      title: 'Uygulama ve Sistemler',
      subtitle: 'KKY kapsamındaki kayıtlı uygulamalar ve servisler',
      columns: ['Uygulama', 'Kategori', 'Teknik Sorumlu', 'Durum', 'Canlıya Geçiş', 'İşlemler'],
      fields: [
        { key: 'name', label: 'Uygulama Adı *', type: 'text', required: true },
        { key: 'category', label: 'Kategori', type: 'text' },
        { key: 'technical_responsible', label: 'Teknik Sorumlu', type: 'text' },
        { key: 'business_owner', label: 'İş Birimi / Sahibi', type: 'text' },
        { key: 'technology', label: 'Teknoloji', type: 'text' },
        { key: 'status', label: 'Durum', type: 'select', options: ['Aktif', 'Bakımda', 'Geliştirmede', 'Pasif'] },
        { key: 'go_live_date', label: 'Canlıya Geçiş Tarihi', type: 'date' },
        { key: 'description', label: 'Açıklama', type: 'textarea' }
      ],
      rowCells: (r) => [
        esc(r.name || '-'),
        esc(r.category || '-'),
        esc(r.technical_responsible || '-'),
        statusBadge(r.status || 'Aktif'),
        esc(formatDate(r.go_live_date))
      ]
    },
    projects: {
      title: 'Projeler',
      subtitle: 'Devam eden ve planlanan BT projeleri',
      columns: ['Proje', 'Sorumlu', 'İlerleme', 'Durum', 'Bitiş Tarihi', 'Tamamlandı', 'İşlemler'],
      fields: [
        { key: 'name', label: 'Proje Adı *', type: 'text', required: true },
        { key: 'responsible', label: 'Sorumlu', type: 'text' },
        { key: 'status', label: 'Durum', type: 'select', options: ['Planlandı', 'Devam Ediyor', 'Beklemede', 'Tamamlandı'] },
        { key: 'progress', label: 'İlerleme (%)', type: 'number', min: 0, max: 100 },
        { key: 'start_date', label: 'Başlangıç Tarihi', type: 'date' },
        { key: 'end_date', label: 'Bitiş Tarihi', type: 'date' },
        { key: 'completed', label: 'Tamamlandı (Uygulamalara Aktar)', type: 'checkbox' },
        { key: 'description', label: 'Açıklama', type: 'textarea' }
      ],
      rowCells: (r) => {
        const done = isProjectCompleted(r);
        return [
          `<span class="${done ? 'line-through text-slate-400' : ''}">${esc(r.name || '-')}</span>`,
          esc(r.responsible || '-'),
          `${Number(r.progress) || 0}%`,
          statusBadge(done ? 'Tamamlandı' : (r.status || 'Devam Ediyor')),
          esc(formatDate(r.end_date)),
          `
            <label class="inline-flex items-center justify-center p-1.5 rounded-lg hover:bg-slate-200/60 cursor-pointer">
              <input type="checkbox" ${done ? 'checked' : ''} data-project-toggle="${esc(r.id)}"
                class="w-4 h-4 rounded text-indigo-600 focus:ring-indigo-500 border-slate-300 cursor-pointer">
            </label>
          `
        ];
      }
    },
    integrations: {
      title: 'Entegrasyonlar',
      subtitle: 'Kurum içi ve kurum dışı servis entegrasyonları',
      columns: ['Entegrasyon', 'Kaynak → Hedef', 'Kapsam', 'Teknik Sorumlu', 'Doküman', 'Durum', 'İşlemler'],
      fields: [
        { key: 'name', label: 'Entegrasyon Adı *', type: 'text', required: true },
        { key: 'source_system', label: 'Kaynak Sistem', type: 'text' },
        { key: 'target_system', label: 'Hedef Sistem', type: 'text' },
        { key: 'scope_type', label: 'Kapsam', type: 'select', options: ['Kurum İçi', 'Kurum Dışı'] },
        { key: 'technical_responsible', label: 'Teknik Sorumlu', type: 'text' },
        { key: 'test_url', label: 'Test URL', type: 'url', placeholder: 'https://test...' },
        { key: 'prod_url', label: 'Canlı URL', type: 'url', placeholder: 'https://...' },
        { key: 'active_env', label: 'Aktif Ortam', type: 'select', options: ['test', 'prod'] },
        { key: 'doc_file', label: 'Doküman (PDF, Word, Excel, ZIP)', type: 'file' },
        { key: 'status', label: 'Durum', type: 'select', options: ['Aktif', 'Testte', 'Sorunlu', 'Pasif'] },
        { key: 'description', label: 'Açıklama', type: 'textarea' }
      ],
      rowCells: (r) => {
        const env = r.active_env === 'prod' ? 'prod' : 'test';
        const activeUrl = env === 'prod' ? r.prod_url : r.test_url;
        const badgeCls = env === 'prod'
          ? 'bg-emerald-50 text-emerald-700'
          : 'bg-amber-50 text-amber-700';
        const urlLine = activeUrl
          ? `<div class="mt-1 flex items-center gap-1.5 text-[11px] font-normal text-slate-500">
               <span class="px-1.5 py-0.5 rounded font-semibold ${badgeCls}">${env === 'prod' ? 'CANLI' : 'TEST'}</span>
               <span class="truncate max-w-[220px]" title="${esc(activeUrl)}">${esc(shortText(activeUrl, 34))}</span>
             </div>`
          : '';

        const scope = getIntegrationScope(r);
        const scopeCls = scope === 'Kurum İçi'
          ? 'bg-indigo-50 text-indigo-700'
          : 'bg-sky-50 text-sky-700';

        const docCell = r.doc_url && isSafeUrl(r.doc_url)
          ? `<a href="${esc(r.doc_url)}" target="_blank" rel="noopener noreferrer" download="${esc(r.doc_name || 'dokuman')}"
               class="inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-semibold rounded-lg bg-indigo-50 text-indigo-700 hover:bg-indigo-100 whitespace-nowrap"
               title="${esc(r.doc_name || 'Dokümanı indir')}">
               <i class="fa-solid fa-download"></i><span>${esc(shortText(r.doc_name || 'İndir', 18))}</span>
             </a>`
          : `<span class="text-slate-400 text-xs">-</span>`;

        return [
          `<div>${esc(r.name || '-')}</div>${urlLine}`,
          esc(`${r.source_system || '-'} → ${r.target_system || '-'}`),
          `<span class="px-2.5 py-1 text-xs font-semibold rounded-full ${scopeCls}">${esc(scope)}</span>`,
          esc(r.technical_responsible || '-'),
          docCell,
          statusBadge(r.status || 'Aktif')
        ];
      }
    },
    tasks: {
      title: 'Görevler',
      subtitle: 'Açık ve takip edilen şube görevleri',
      columns: ['Görev', 'Sorumlu', 'Öncelik', 'Durum', 'Termin Tarihi', 'Tamamlandı', 'İşlemler'],
      fields: [
        { key: 'title', label: 'Görev Başlığı *', type: 'text', required: true },
        { key: 'responsible', label: 'Sorumlu', type: 'text' },
        { key: 'priority', label: 'Öncelik', type: 'select', options: ['Düşük', 'Orta', 'Yüksek', 'Kritik'] },
        { key: 'status', label: 'Durum', type: 'select', options: ['Açık', 'Devam Ediyor', 'Beklemede', 'Tamamlandı'] },
        { key: 'due_date', label: 'Termin Tarihi', type: 'date' },
        { key: 'completed', label: 'Tamamlandı', type: 'checkbox' },
        { key: 'description', label: 'Açıklama', type: 'textarea' }
      ],
      rowCells: (r) => {
        const done = isTaskCompleted(r);
        return [
          `<span class="${done ? 'line-through text-slate-400' : ''}">${esc(r.title || '-')}</span>`,
          esc(r.responsible || '-'),
          esc(r.priority || 'Orta'),
          statusBadge(done ? 'Tamamlandı' : (r.status || 'Açık')),
          esc(formatDate(r.due_date)),
          `
            <label class="inline-flex items-center justify-center p-1.5 rounded-lg hover:bg-slate-200/60 cursor-pointer">
              <input type="checkbox" ${done ? 'checked' : ''} data-task-toggle="${esc(r.id)}"
                class="w-4 h-4 rounded text-indigo-600 focus:ring-indigo-500 border-slate-300 cursor-pointer">
            </label>
          `
        ];
      }
    },
    meetings: {
      title: 'Toplantılar',
      subtitle: 'Planlanan ve gerçekleşen toplantılar',
      columns: ['Toplantı', 'Tarih', 'Katılımcılar', 'Gündem', 'Kararlar', 'İşlemler'],
      fields: [
        { key: 'title', label: 'Toplantı Başlığı *', type: 'text', required: true },
        { key: 'meeting_date', label: 'Toplantı Tarihi ve Saati', type: 'datetime-local' },
        { key: 'participants', label: 'Katılımcılar', type: 'text' },
        { key: 'agenda', label: 'Gündem', type: 'textarea' },
        { key: 'decisions', label: 'Alınan Kararlar', type: 'textarea' }
      ],
      rowCells: (r) => [
        esc(r.title || '-'),
        esc(formatDateTime(r.meeting_date)),
        esc(r.participants || '-'),
        esc(shortText(r.agenda)),
        esc(shortText(r.decisions))
      ]
    }
  };

  let currentModule = null;
  let taskTab = 'active';
  let integrationTab = 'internal';
  let editingId = null;
  let isSubmitting = false;
  let pendingDelete = null;

  const moduleSortState = new Map();

  function parseSortDate(val) {
    const clean = String(val || '').trim();
    if (!clean || clean === '-') return null;
    const ymd = clean.match(/^(\d{4})-(\d{2})-(\d{2})/);
    if (ymd) return Date.UTC(+ymd[1], +ymd[2] - 1, +ymd[3]);
    const tr = clean.match(/^(\d{1,2})[./-](\d{1,2})[./-](\d{4})/);
    if (tr) return Date.UTC(+tr[3], +tr[2] - 1, +tr[1]);
    const dt = new Date(clean);
    return isNaN(dt.getTime()) ? null : dt.getTime();
  }

  function parseSortNum(val) {
    const clean = String(val || '').replace(/\s+/g, ' ').trim();
    if (!clean || clean === '-') return null;
    if (!/^[+-]?[\d.,\s%₺$€]+$/.test(clean)) return null;
    const m = clean.match(/([+-]?\d[\d.]*,\d{1,2}|[+-]?\d[\d.]*)/);
    if (!m) return null;
    const norm = m[1].includes(',')
      ? m[1].replace(/\./g, '').replace(',', '.')
      : m[1].replace(/,/g, '');
    const n = parseFloat(norm);
    return Number.isFinite(n) ? n : null;
  }

  function getSortValue(mod, r, colIdx) {
    if (mod === 'personnel') {
      return [
        r.full_name || r.name || '',
        r.title || r.role || '',
        r.module || '',
        r.email || '',
        r.phone || '',
        r.status || (r.is_active === false ? 'Pasif' : 'Aktif')
      ][colIdx] ?? '';
    }
    if (mod === 'applications') {
      return [
        r.name || '',
        r.category || '',
        r.technical_responsible || '',
        r.status || 'Aktif',
        r.go_live_date || ''
      ][colIdx] ?? '';
    }
    if (mod === 'projects') {
      const done = isProjectCompleted(r);
      return [
        r.name || '',
        r.responsible || '',
        Number(r.progress) || 0,
        done ? 'Tamamlandı' : (r.status || 'Devam Ediyor'),
        r.end_date || '',
        done ? 1 : 0
      ][colIdx] ?? '';
    }
    if (mod === 'integrations') {
      return [
        r.name || '',
        `${r.source_system || ''} ${r.target_system || ''}`,
        getIntegrationScope(r),
        r.technical_responsible || '',
        r.doc_name || '',
        r.status || 'Aktif'
      ][colIdx] ?? '';
    }
    if (mod === 'tasks') {
      const done = isTaskCompleted(r);
      return [
        r.title || '',
        r.responsible || '',
        r.priority || 'Orta',
        done ? 'Tamamlandı' : (r.status || 'Açık'),
        r.due_date || '',
        done ? 1 : 0
      ][colIdx] ?? '';
    }
    if (mod === 'meetings') {
      return [
        r.title || '',
        r.meeting_date || '',
        r.participants || '',
        r.agenda || '',
        r.decisions || ''
      ][colIdx] ?? '';
    }
    return '';
  }

  function sortModuleRows(mod, rows) {
    const st = moduleSortState.get(mod);
    if (!st || st.col < 0) return rows;
    const mul = st.dir === 'desc' ? -1 : 1;

    return [...rows].sort((a, b) => {
      const va = getSortValue(mod, a, st.col);
      const vb = getSortValue(mod, b, st.col);

      const da = parseSortDate(va);
      const db = parseSortDate(vb);
      if (da !== null && db !== null) return (da - db) * mul;

      const na = parseSortNum(va);
      const nb = parseSortNum(vb);
      if (na !== null && nb !== null) return (na - nb) * mul;

      const sa = String(va ?? '').trim();
      const sb = String(vb ?? '').trim();
      if (!sa && !sb) return 0;
      if (!sa) return 1;
      if (!sb) return -1;
      return sa.localeCompare(sb, 'tr-TR', { numeric: true, sensitivity: 'base' }) * mul;
    });
  }

  function isTaskCompleted(r) {
    return Boolean(r?.completed) || String(r?.status || '').toLocaleLowerCase('tr-TR') === 'tamamlandı';
  }

  function isProjectCompleted(r) {
    return Boolean(r?.completed) || String(r?.status || '').toLocaleLowerCase('tr-TR') === 'tamamlandı';
  }

  function getIntegrationScope(r) {
    const raw = String(r?.scope_type || r?.institution || '').trim().toLocaleLowerCase('tr-TR');
    if (raw.includes('dış') || raw === 'external') return 'Kurum Dışı';
    if (raw.includes('i̇ç') || raw.includes('iç') || raw === 'internal') return 'Kurum İçi';
    return 'Kurum İçi';
  }

  function esc(v) {
    const d = document.createElement('div');
    d.textContent = v == null ? '' : String(v);
    return d.innerHTML;
  }

  function isSafeUrl(val) {
    return typeof val === 'string' && /^https?:\/\//i.test(val.trim());
  }

  function shortText(v, max = 48) {
    const s = String(v || '').trim();
    if (!s) return '-';
    return s.length > max ? s.slice(0, max) + '…' : s;
  }

  function formatDate(val) {
    if (!val) return '-';
    return String(val).slice(0, 10);
  }

  function formatDateTime(val) {
    if (!val) return '-';
    const d = new Date(val);
    return isNaN(d.getTime()) ? String(val) : d.toLocaleString('tr-TR');
  }

  function statusBadge(status) {
    const s = String(status || '').toLocaleLowerCase('tr-TR');
    let cls = 'bg-indigo-50 text-indigo-700';
    if (s.includes('tamam') || s === 'aktif') cls = 'bg-emerald-50 text-emerald-700';
    else if (s.includes('bekle') || s.includes('bakım') || s.includes('test') || s.includes('izin')) cls = 'bg-amber-50 text-amber-700';
    else if (s.includes('sorun') || s.includes('pasif')) cls = 'bg-rose-50 text-rose-700';
    return `<span class="px-2.5 py-1 text-xs font-semibold rounded-full ${cls}">${esc(status)}</span>`;
  }

  function getRecordLabel(mod, r) {
    return r?.name || r?.title || r?.full_name || `Kayıt #${r?.id ?? ''}`;
  }

  function getRows(mod) {
    if (!mod) return [];
    if (mod === 'personnel') {
      return window.KKYPersonnel?.getAll?.() || window.KKYModules?.getItems?.('personnel') || [];
    }
    return window.KKYModules?.getItems?.(mod) || [];
  }

  function getFilteredRows(mod) {
    const q = (document.getElementById('moduleSearchInput')?.value || '').trim().toLocaleLowerCase('tr-TR');
    return getRows(mod).filter((r) => {
      if (mod === 'tasks') {
        const done = isTaskCompleted(r);
        if (taskTab === 'completed' && !done) return false;
        if (taskTab === 'active' && done) return false;
      }
      if (mod === 'integrations') {
        const scope = getIntegrationScope(r);
        if (integrationTab === 'external' && scope !== 'Kurum Dışı') return false;
        if (integrationTab === 'internal' && scope !== 'Kurum İçi') return false;
      }
      if (!q) return true;
      return JSON.stringify(r).toLocaleLowerCase('tr-TR').includes(q);
    });
  }

  async function promoteCompletedProject(projectRecord, switchToApps = true) {
    if (!projectRecord || !isProjectCompleted(projectRecord)) return false;

    const existingApps = window.KKYModules?.getItems?.('applications') || [];
    const projName = String(projectRecord.name || '').trim().toLocaleLowerCase('tr-TR');
    const duplicate = existingApps.some(
      (a) => String(a.name || '').trim().toLocaleLowerCase('tr-TR') === projName
    );

    if (!projectRecord.transferred_to_app && !duplicate) {
      const appPayload = {
        name: projectRecord.name,
        category: 'Proje Çıktısı',
        technical_responsible: projectRecord.responsible || '',
        business_owner: 'KKY Şube Müdürlüğü',
        technology: '',
        status: 'Aktif',
        go_live_date: projectRecord.end_date || new Date().toISOString().slice(0, 10),
        description: projectRecord.description || `Projeler modülünden aktarıldı: ${projectRecord.name}`
      };

      const created = await window.KKYModules?.createItem?.('applications', appPayload);
      if (created?.ok === false) {
        notifyError(created.error || 'Uygulamalar modülüne aktarım yapılamadı.');
        return false;
      }
    }

    if (projectRecord.id != null && !projectRecord.transferred_to_app) {
      await window.KKYModules?.updateItem?.('projects', projectRecord.id, {
        completed: true,
        status: 'Tamamlandı',
        progress: 100,
        transferred_to_app: true
      });
    }

    notifyInfo('Proje tamamlandı ve Uygulamalar modülüne aktarıldı.');
    window.KKYDashboard?.refresh?.({ source: 'project-promoted' });

    if (switchToApps) {
      showModule('applications');
    }
    return true;
  }

  async function uploadIntegrationDoc(file) {
    const client = window.supabaseClient || window.KKYSupabase || window.sb;
    if (!client?.storage) {
      throw new Error('Supabase Storage istemcisi bulunamadı.');
    }
    const safeName = String(file.name || 'dokuman').replace(/[^a-zA-Z0-9._-]/g, '_');
    const path = `${Date.now()}_${Math.random().toString(36).slice(2, 8)}_${safeName}`;

    const { error } = await client.storage
      .from('integration-docs')
      .upload(path, file, { upsert: false });
    if (error) throw error;

    const { data } = client.storage
      .from('integration-docs')
      .getPublicUrl(path);

    return {
      doc_name: file.name,
      doc_path: path,
      doc_url: data?.publicUrl || ''
    };
  }

  function syncTabStyles(activeKey) {
    document.querySelectorAll('[data-module-tab]').forEach((btn) => {
      const active = btn.dataset.moduleTab === activeKey;
      btn.classList.toggle('bg-indigo-600', active);
      btn.classList.toggle('text-white', active);
      btn.classList.toggle('text-slate-600', !active);
    });
  }

  function notifyError(msg) {
    console.error('[KKYModulesUI]', msg);
    if (typeof window.KKYAudit?.showToast === 'function') window.KKYAudit.showToast(msg, 'error');
    else if (typeof window.showToast === 'function') window.showToast(msg, 'error');
  }

  function notifyInfo(msg) {
    if (typeof window.KKYAudit?.showToast === 'function') window.KKYAudit.showToast(msg, 'success');
    else if (typeof window.showToast === 'function') window.showToast(msg, 'success');
  }

  function ensureExportButtons() {
    const addBtn = document.getElementById('btnModuleAdd');
    if (!addBtn || !addBtn.parentElement) return;
    if (document.getElementById('btnModuleExportCsv') && document.getElementById('btnModuleExportPdf')) return;

    const wrap = document.createElement('div');
    wrap.className = 'flex items-center gap-2 mr-1';
    wrap.innerHTML = `
      <button id="btnModuleExportCsv" type="button"
        class="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-emerald-700 bg-emerald-50 border border-emerald-200 rounded-xl hover:bg-emerald-100 cursor-pointer">
        <i class="fa-solid fa-file-excel"></i><span>Excel</span>
      </button>
      <button id="btnModuleExportPdf" type="button"
        class="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-rose-700 bg-rose-50 border border-rose-200 rounded-xl hover:bg-rose-100 cursor-pointer">
        <i class="fa-solid fa-file-pdf"></i><span>PDF</span>
      </button>
    `;
    addBtn.parentElement.insertBefore(wrap, addBtn);
  }

  function ensureTaskTabsBar() {
    const ws = document.getElementById('moduleWorkspace');
    if (!ws) return;
    let bar = document.getElementById('kkyTaskTabsBar');

    if (currentModule !== 'tasks') {
      bar?.classList.add('hidden');
      return;
    }

    if (!bar) {
      bar = document.createElement('div');
      bar.id = 'kkyTaskTabsBar';
      bar.className = 'px-5 py-2.5 border-b border-slate-100 bg-slate-50/70 flex items-center gap-2';
      bar.innerHTML = `
        <button type="button" data-task-tab="active"
          class="inline-flex items-center gap-2 px-3.5 py-1.5 text-xs font-semibold rounded-xl border cursor-pointer">
          <span>Aktif Görevler</span>
          <span id="kkyTaskActiveCount" class="px-1.5 py-0.5 rounded-full bg-indigo-100 text-indigo-700">0</span>
        </button>
        <button type="button" data-task-tab="completed"
          class="inline-flex items-center gap-2 px-3.5 py-1.5 text-xs font-semibold rounded-xl border cursor-pointer">
          <span>Tamamlananlar</span>
          <span id="kkyTaskCompletedCount" class="px-1.5 py-0.5 rounded-full bg-emerald-100 text-emerald-700">0</span>
        </button>
      `;
      const header = ws.firstElementChild;
      header?.insertAdjacentElement('afterend', bar);
    }

    const allTasks = getRows('tasks');
    const completedCount = allTasks.filter(isTaskCompleted).length;
    const activeCount = allTasks.length - completedCount;

    const activeBadge = document.getElementById('kkyTaskActiveCount');
    const completedBadge = document.getElementById('kkyTaskCompletedCount');
    if (activeBadge) activeBadge.textContent = String(activeCount);
    if (completedBadge) completedBadge.textContent = String(completedCount);

    bar.querySelectorAll('[data-task-tab]').forEach((btn) => {
      const isSelected = btn.dataset.taskTab === taskTab;
      btn.className = isSelected
        ? 'inline-flex items-center gap-2 px-3.5 py-1.5 text-xs font-semibold rounded-xl bg-indigo-600 text-white border border-indigo-600 cursor-pointer'
        : 'inline-flex items-center gap-2 px-3.5 py-1.5 text-xs font-semibold rounded-xl bg-white text-slate-600 border border-slate-200 hover:bg-slate-100 cursor-pointer';
    });

    bar.classList.remove('hidden');
  }

  function ensureIntegrationTabsBar() {
    const ws = document.getElementById('moduleWorkspace');
    if (!ws) return;
    let bar = document.getElementById('kkyIntegrationTabsBar');

    if (currentModule !== 'integrations') {
      bar?.classList.add('hidden');
      return;
    }

    if (!bar) {
      bar = document.createElement('div');
      bar.id = 'kkyIntegrationTabsBar';
      bar.className = 'px-5 py-2.5 border-b border-slate-100 bg-slate-50/70 flex items-center gap-2';
      bar.innerHTML = `
        <button type="button" data-integration-tab="internal"
          class="inline-flex items-center gap-2 px-3.5 py-1.5 text-xs font-semibold rounded-xl border cursor-pointer">
          <span>Kurum İçi</span>
          <span id="kkyIntegrationInternalCount" class="px-1.5 py-0.5 rounded-full bg-indigo-100 text-indigo-700">0</span>
        </button>
        <button type="button" data-integration-tab="external"
          class="inline-flex items-center gap-2 px-3.5 py-1.5 text-xs font-semibold rounded-xl border cursor-pointer">
          <span>Kurum Dışı</span>
          <span id="kkyIntegrationExternalCount" class="px-1.5 py-0.5 rounded-full bg-sky-100 text-sky-700">0</span>
        </button>
      `;
      const header = ws.firstElementChild;
      header?.insertAdjacentElement('afterend', bar);
    }

    const allIntegrations = getRows('integrations');
    const internalCount = allIntegrations.filter((r) => getIntegrationScope(r) === 'Kurum İçi').length;
    const externalCount = allIntegrations.length - internalCount;

    const internalBadge = document.getElementById('kkyIntegrationInternalCount');
    const externalBadge = document.getElementById('kkyIntegrationExternalCount');
    if (internalBadge) internalBadge.textContent = String(internalCount);
    if (externalBadge) externalBadge.textContent = String(externalCount);

    bar.querySelectorAll('[data-integration-tab]').forEach((btn) => {
      const isSelected = btn.dataset.integrationTab === integrationTab;
      btn.className = isSelected
        ? 'inline-flex items-center gap-2 px-3.5 py-1.5 text-xs font-semibold rounded-xl bg-indigo-600 text-white border border-indigo-600 cursor-pointer'
        : 'inline-flex items-center gap-2 px-3.5 py-1.5 text-xs font-semibold rounded-xl bg-white text-slate-600 border border-slate-200 hover:bg-slate-100 cursor-pointer';
    });

    bar.classList.remove('hidden');
  }

  function exportModuleCsv(mod) {
    const schema = SCHEMAS[mod];
    if (!schema) return;
    const rows = sortModuleRows(mod, getFilteredRows(mod));
    if (!rows.length) {
      notifyError('Dışa aktarılacak kayıt bulunamadı.');
      return;
    }

    const exportFields = schema.fields.filter((f) => f.type !== 'file');
    const headers = ['#', ...exportFields.map((f) => f.label.replace(/\s*\*$/, ''))];
    const csvEsc = (v) => `"${String(v == null ? '' : v).replace(/"/g, '""')}"`;

    const lines = [
      headers.map(csvEsc).join(';'),
      ...rows.map((r, idx) =>
        [
          csvEsc(idx + 1),
          ...exportFields.map((f) => {
            if (f.key === 'completed') {
              const done = mod === 'projects' ? isProjectCompleted(r) : isTaskCompleted(r);
              return csvEsc(done ? 'Evet' : 'Hayır');
            }
            if (f.key === 'scope_type') return csvEsc(getIntegrationScope(r));
            const val = r[f.key];
            if (f.type === 'date') return csvEsc(formatDate(val));
            if (f.type === 'datetime-local') return csvEsc(formatDateTime(val));
            return csvEsc(val ?? '');
          })
        ].join(';')
      )
    ];

    const blob = new Blob(['\uFEFF' + lines.join('\r\n')], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${mod}_${new Date().toISOString().slice(0, 10)}.csv`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    notifyInfo(`${schema.title} Excel/CSV çıktısı indirildi.`);
  }

  function exportModulePdf(mod) {
    const schema = SCHEMAS[mod];
    if (!schema) return;
    const rows = sortModuleRows(mod, getFilteredRows(mod));
    if (!rows.length) {
      notifyError('PDF çıktısı için kayıt bulunamadı.');
      return;
    }

    const nowStr = new Date().toLocaleString('tr-TR');
    const totalCount = rows.length;
    const activeCount = rows.filter((r) => String(r.status || '').toLocaleLowerCase('tr-TR') === 'aktif').length;
    const issueCount = rows.filter((r) => {
      const s = String(r.status || '').toLocaleLowerCase('tr-TR');
      return s.includes('sorun') || s.includes('pasif') || s.includes('bekle');
    }).length;

    const exportFields = schema.fields.filter((f) => f.type !== 'file' && f.key !== 'description' && f.key !== 'agenda' && f.key !== 'decisions');
    const headHtml = `<th style="width:36px;text-align:center">#</th>` + exportFields.map((f) => `<th>${esc(f.label.replace(/\s*\*$/, ''))}</th>`).join('');
    const bodyHtml = rows
      .map((r, idx) => {
        const numTd = `<td style="text-align:center;font-weight:600;color:#64748b">${idx + 1}</td>`;
        const tds = exportFields
          .map((f) => {
            if (f.key === 'completed') {
              const done = mod === 'projects' ? isProjectCompleted(r) : isTaskCompleted(r);
              return `<td><span class="pill ${done ? 'pill-ok' : 'pill-warn'}">${done ? 'Evet' : 'Hayır'}</span></td>`;
            }
            if (f.key === 'scope_type') {
              const scope = getIntegrationScope(r);
              return `<td><span class="pill ${scope === 'Kurum İçi' ? 'pill-ok' : 'pill-warn'}">${esc(scope)}</span></td>`;
            }
            const v = r[f.key];
            if (f.key === 'status') {
              const s = String(v || '').toLocaleLowerCase('tr-TR');
              const cls = s === 'aktif' || s.includes('tamam') ? 'pill-ok' : (s.includes('sorun') || s.includes('pasif') ? 'pill-bad' : 'pill-warn');
              return `<td><span class="pill ${cls}">${esc(v || '-')}</span></td>`;
            }
            if (f.type === 'date') return `<td>${esc(formatDate(v))}</td>`;
            if (f.type === 'datetime-local') return `<td>${esc(formatDateTime(v))}</td>`;
            if (f.type === 'number') return `<td>${Number(v) || 0}%</td>`;
            return `<td>${esc(v ?? '-')}</td>`;
          })
          .join('');
        return `<tr>${numTd}${tds}</tr>`;
      })
      .join('');

    const win = window.open('', '_blank', 'width=1100,height=780');
    if (!win) {
      notifyError('Tarayıcı açılır pencereyi engelledi. PDF için izin verin.');
      return;
    }

    win.document.write(`<!DOCTYPE html>
<html lang="tr">
<head>
<meta charset="UTF-8">
<title>${esc(schema.title)} Raporu — KKY</title>
<style>
  @page { size: A4 landscape; margin: 14mm; }
  body { font-family: Inter, Arial, sans-serif; color: #0f172a; margin: 0; background: #fff; }
  .banner { display: flex; justify-content: space-between; align-items: flex-end; padding: 18px 22px; border-radius: 14px; background: linear-gradient(135deg, #312e81, #4f46e5); color: #fff; }
  .banner h1 { margin: 0; font-size: 20px; font-weight: 700; }
  .banner p { margin: 4px 0 0; font-size: 12px; opacity: 0.9; }
  .meta { text-align: right; font-size: 11px; opacity: 0.92; }
  .cards { display: grid; grid-template-columns: repeat(3, 1fr); gap: 12px; margin: 14px 0; }
  .card { border: 1px solid #e2e8f0; border-radius: 12px; padding: 12px 14px; background: #f8fafc; }
  .card .k { font-size: 11px; text-transform: uppercase; color: #64748b; font-weight: 600; }
  .card .v { font-size: 20px; font-weight: 700; margin-top: 4px; color: #0f172a; }
  table { width: 100%; border-collapse: collapse; font-size: 11px; }
  th { background: #eef2ff; color: #3730a3; text-align: left; padding: 8px 10px; border-bottom: 2px solid #c7d2fe; }
  td { padding: 7px 10px; border-bottom: 1px solid #e2e8f0; vertical-align: top; word-break: break-word; }
  tr:nth-child(even) td { background: #f8fafc; }
  .pill { display: inline-block; padding: 2px 8px; border-radius: 999px; font-size: 10px; font-weight: 700; }
  .pill-ok { background: #dcfce7; color: #166534; }
  .pill-warn { background: #fef3c7; color: #92400e; }
  .pill-bad { background: #fee2e2; color: #991b1b; }
  .foot { margin-top: 12px; font-size: 10px; color: #64748b; display: flex; justify-content: space-between; }
  @media print { .no-print { display: none; } }
</style>
</head>
<body>
  <div class="banner">
    <div>
      <h1>${esc(schema.title)} Raporu</h1>
      <p>TCDD Taşımacılık A.Ş. · Bilgi Teknolojileri Dairesi Başkanlığı — ${esc(schema.subtitle)}</p>
    </div>
    <div class="meta">
      <div>KKY Şube Yönetim Paneli</div>
      <div>Oluşturulma: ${esc(nowStr)}</div>
    </div>
  </div>
  <div class="cards">
    <div class="card"><div class="k">Toplam Kayıt</div><div class="v">${totalCount}</div></div>
    <div class="card"><div class="k">Aktif Kayıt</div><div class="v">${activeCount}</div></div>
    <div class="card"><div class="k">Dikkat / Bekleyen</div><div class="v">${issueCount}</div></div>
  </div>
  <table>
    <thead><tr>${headHtml}</tr></thead>
    <tbody>${bodyHtml}</tbody>
  </table>
  <div class="foot">
    <span>Kurumsal İç Kullanım Raporu</span>
    <button class="no-print" onclick="window.print()">Yazdır / PDF Kaydet</button>
  </div>
</body>
</html>`);
    win.document.close();
    win.addEventListener('load', () => setTimeout(() => win.print(), 250), { once: true });
  }

  function ensureDetailModal() {
    let el = document.getElementById('kkyDetailModal');
    if (el) return el;

    el = document.createElement('div');
    el.id = 'kkyDetailModal';
    el.className = 'fixed inset-0 z-50 hidden items-center justify-center bg-slate-900/50 p-4';
    el.innerHTML = `
      <div class="w-full max-w-2xl rounded-2xl bg-white shadow-xl border border-slate-200 overflow-hidden">
        <div class="flex items-start justify-between gap-4 px-6 py-4 border-b border-slate-200">
          <div>
            <p id="kkyDetailModuleLabel" class="text-xs font-semibold uppercase tracking-wider text-indigo-600"></p>
            <h3 id="kkyDetailTitle" class="text-lg font-bold text-slate-900 mt-0.5"></h3>
          </div>
          <button type="button" data-detail-close class="px-2.5 py-1 rounded-lg text-slate-500 hover:bg-slate-100 cursor-pointer">✕</button>
        </div>
        <div id="kkyDetailBody" class="px-6 py-5 max-h-[68vh] overflow-y-auto space-y-3"></div>
        <div class="flex items-center justify-end gap-2 px-6 py-3.5 border-t border-slate-200 bg-slate-50">
          <button type="button" data-detail-close class="px-4 py-2 text-sm font-medium rounded-xl border border-slate-300 bg-white text-slate-700 hover:bg-slate-100 cursor-pointer">Kapat</button>
          <button type="button" id="kkyDetailEditBtn" class="hidden px-4 py-2 text-sm font-semibold rounded-xl bg-indigo-600 text-white hover:bg-indigo-700 cursor-pointer">Düzenle</button>
        </div>
      </div>
    `;
    document.body.appendChild(el);
    return el;
  }

  function formatDetailValue(field, record) {
    if (field.type === 'file') {
      if (record?.doc_url && isSafeUrl(record.doc_url)) {
        return `
          <a href="${esc(record.doc_url)}" target="_blank" rel="noopener noreferrer" download="${esc(record.doc_name || 'dokuman')}"
             class="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg bg-indigo-50 text-indigo-700 hover:bg-indigo-100">
            <i class="fa-solid fa-download"></i><span>${esc(record.doc_name || 'Dokümanı İndir')}</span>
          </a>
        `;
      }
      return '<span class="text-slate-400">-</span>';
    }
    if (field.key === 'completed') {
      const done = currentModule === 'projects' ? isProjectCompleted(record) : isTaskCompleted(record);
      return done
        ? '<span class="px-2 py-0.5 text-xs font-semibold rounded-full bg-emerald-50 text-emerald-700">Evet</span>'
        : '<span class="px-2 py-0.5 text-xs font-semibold rounded-full bg-amber-50 text-amber-700">Hayır</span>';
    }
    if (field.key === 'scope_type') {
      const scope = getIntegrationScope(record);
      return `<span class="px-2 py-0.5 text-xs font-semibold rounded-full ${scope === 'Kurum İçi' ? 'bg-indigo-50 text-indigo-700' : 'bg-sky-50 text-sky-700'}">${esc(scope)}</span>`;
    }
    const val = record?.[field.key];
    if (val == null || String(val).trim() === '') return '<span class="text-slate-400">-</span>';
    if (field.key === 'status') return statusBadge(val);
    if (field.key === 'active_env') {
      const isProd = val === 'prod';
      return `<span class="px-2 py-0.5 text-xs font-semibold rounded-full ${isProd ? 'bg-emerald-50 text-emerald-700' : 'bg-amber-50 text-amber-700'}">${isProd ? 'CANLI (prod)' : 'TEST (test)'}</span>`;
    }
    if (field.type === 'url' && isSafeUrl(val)) {
      return `
        <div class="flex flex-wrap items-center gap-2">
          <a href="${esc(val)}" target="_blank" rel="noopener noreferrer" class="text-indigo-600 hover:underline break-all">${esc(val)}</a>
          <button type="button" data-copy-url="${esc(val)}" class="px-2 py-0.5 text-[11px] font-medium rounded-md bg-slate-100 text-slate-700 hover:bg-slate-200 cursor-pointer">Kopyala</button>
        </div>
      `;
    }
    if (field.type === 'date') return esc(formatDate(val));
    if (field.type === 'datetime-local') return esc(formatDateTime(val));
    if (field.type === 'number') return `${Number(val) || 0}%`;
    return `<div class="whitespace-pre-wrap break-words text-slate-800">${esc(val)}</div>`;
  }

  function openDetailModal(mod, record) {
    const schema = SCHEMAS[mod];
    if (!schema || !record) return;

    const modal = ensureDetailModal();
    const canWrite = window.KKYAuth?.canWrite?.() ?? false;

    document.getElementById('kkyDetailModuleLabel').textContent = schema.title;
    document.getElementById('kkyDetailTitle').textContent = getRecordLabel(mod, record);

    document.getElementById('kkyDetailBody').innerHTML = `
      <dl class="grid grid-cols-1 sm:grid-cols-2 gap-3">
        ${schema.fields
          .map((f) => {
            const fullWidth = f.type === 'textarea' || f.type === 'url' || f.type === 'file' ? 'sm:col-span-2' : '';
            return `
              <div class="rounded-xl border border-slate-200/80 bg-slate-50/60 p-3 ${fullWidth}">
                <dt class="text-[11px] font-semibold uppercase tracking-wide text-slate-500 mb-1">${esc(f.label.replace(/\s*\*$/, ''))}</dt>
                <dd class="text-sm">${formatDetailValue(f, record)}</dd>
              </div>
            `;
          })
          .join('')}
      </dl>
    `;

    const editBtn = document.getElementById('kkyDetailEditBtn');
    if (editBtn) {
      editBtn.classList.toggle('hidden', !canWrite);
      editBtn.dataset.detailEditMod = mod;
      editBtn.dataset.detailEditId = String(record.id);
    }

    modal.classList.remove('hidden');
    modal.classList.add('flex');
  }

  function closeDetailModal() {
    const modal = document.getElementById('kkyDetailModal');
    if (!modal) return;
    modal.classList.add('hidden');
    modal.classList.remove('flex');
  }

  function ensureConfirmModal() {
    let el = document.getElementById('kkyConfirmModal');
    if (el) return el;

    el = document.createElement('div');
    el.id = 'kkyConfirmModal';
    el.className = 'fixed inset-0 z-[60] hidden items-center justify-center bg-slate-900/50 p-4';
    el.innerHTML = `
      <div class="w-full max-w-md rounded-2xl bg-white shadow-xl border border-slate-200 overflow-hidden">
        <div class="px-6 py-4 border-b border-slate-200">
          <h3 class="text-base font-bold text-slate-900">Silme Onayı</h3>
        </div>
        <div class="px-6 py-5 space-y-2">
          <p id="kkyConfirmMessage" class="text-sm text-slate-700"></p>
          <p class="text-xs text-slate-500">Bu işlem geri alınamaz.</p>
        </div>
        <div class="flex items-center justify-end gap-2 px-6 py-3.5 border-t border-slate-200 bg-slate-50">
          <button type="button" id="kkyConfirmNoBtn" class="px-4 py-2 text-sm font-medium rounded-xl border border-slate-300 bg-white text-slate-700 hover:bg-slate-100 cursor-pointer">Hayır</button>
          <button type="button" id="kkyConfirmYesBtn" class="px-4 py-2 text-sm font-semibold rounded-xl bg-rose-600 text-white hover:bg-rose-700 cursor-pointer">Evet, Sil</button>
        </div>
      </div>
    `;
    document.body.appendChild(el);
    return el;
  }

  function openDeleteConfirm(mod, record) {
    pendingDelete = { mod, id: record.id };
    const modal = ensureConfirmModal();
    document.getElementById('kkyConfirmMessage').innerHTML =
      `<strong>${esc(getRecordLabel(mod, record))}</strong> kaydını silmek istediğinize emin misiniz?`;
    modal.classList.remove('hidden');
    modal.classList.add('flex');
  }

  function closeDeleteConfirm() {
    const modal = document.getElementById('kkyConfirmModal');
    if (!modal) return;
    modal.classList.add('hidden');
    modal.classList.remove('flex');
    pendingDelete = null;
  }

  function renderTable() {
    if (!currentModule) return;
    ensureExportButtons();
    ensureTaskTabsBar();
    ensureIntegrationTabsBar();

    const schema = SCHEMAS[currentModule];
    const head = document.getElementById('moduleTableHead');
    const body = document.getElementById('moduleTableBody');
    const canWrite = window.KKYAuth?.canWrite?.() ?? false;
    const canDelete = window.KKYAuth?.canDelete?.() ?? false;
    const st = moduleSortState.get(currentModule) || { col: -1, dir: 'asc' };

    if (head) {
      head.innerHTML =
        `<th class="py-3 px-3 text-center w-12">#</th>` +
        schema.columns
          .map((c, i) => {
            const isAction = i === schema.columns.length - 1;
            if (isAction) {
              return `<th class="py-3 px-4 text-center">${esc(c)}</th>`;
            }
            const active = st.col === i;
            const icon = active ? (st.dir === 'asc' ? '▲' : '▼') : '⇅';
            const cls = active ? 'text-indigo-700' : '';
            return `<th data-ui-sort="${i}" class="py-3 px-4 cursor-pointer select-none hover:text-indigo-700 whitespace-nowrap ${cls}">${esc(c)} <span class="text-[10px] ${active ? 'opacity-100' : 'opacity-50'}">${icon}</span></th>`;
          })
          .join('');
    }

    const rows = sortModuleRows(currentModule, getFilteredRows(currentModule));
    if (!body) return;
    if (rows.length === 0) {
      body.innerHTML = `<tr><td colspan="${schema.columns.length + 1}" class="py-10 text-center text-slate-400">Kayıt bulunamadı.</td></tr>`;
      return;
    }

    body.innerHTML = rows
      .map((r, idx) => {
        const numCell = `<td class="py-3 px-3 text-center text-xs font-semibold text-slate-400 tabular-nums">${idx + 1}</td>`;
        const cells = schema
          .rowCells(r)
          .map((html, i) => `<td class="py-3 px-4 ${i === 0 ? 'font-medium text-slate-900' : 'text-slate-600'}">${html}</td>`)
          .join('');
        return `
          <tr class="hover:bg-slate-50">
            ${numCell}
            ${cells}
            <td class="py-3 px-4 text-center whitespace-nowrap">
              <button type="button" data-mod-detail="${esc(r.id)}" class="px-2.5 py-1 text-xs rounded-lg bg-slate-100 text-slate-700 hover:bg-slate-200 mr-1 cursor-pointer">Detay</button>
              ${canWrite ? `<button type="button" data-mod-edit="${esc(r.id)}" class="px-2.5 py-1 text-xs rounded-lg bg-indigo-50 text-indigo-700 hover:bg-indigo-100 mr-1 cursor-pointer">Düzenle</button>` : ''}
              ${canDelete ? `<button type="button" data-mod-del="${esc(r.id)}" class="px-2.5 py-1 text-xs rounded-lg bg-rose-50 text-rose-700 hover:bg-rose-100 cursor-pointer">Sil</button>` : ''}
            </td>
          </tr>
        `;
      })
      .join('');
  }

  function showOverview() {
    currentModule = null;
    ensureTaskTabsBar();
    ensureIntegrationTabsBar();
    document.getElementById('moduleWorkspace')?.classList.add('hidden');
    document.getElementById('contractsStatsSection')?.classList.add('hidden');
    document.getElementById('contractsTableSection')?.classList.add('hidden');
    document.getElementById('kkyOverviewSection')?.classList.remove('hidden');

    syncTabStyles('overview');
    window.KKYDashboard?.refresh?.({ source: 'overview' });
  }

  function showModule(mod) {
    if (mod === 'overview') {
      showOverview();
      return;
    }
    if (!SCHEMAS[mod]) return;
    currentModule = mod;
    if (mod === 'tasks') taskTab = 'active';
    if (mod === 'integrations') integrationTab = 'internal';
    const schema = SCHEMAS[mod];

    document.getElementById('kkyOverviewSection')?.classList.add('hidden');
    document.getElementById('contractsStatsSection')?.classList.add('hidden');
    document.getElementById('contractsTableSection')?.classList.add('hidden');

    const ws = document.getElementById('moduleWorkspace');
    ws?.classList.remove('hidden');
    document.getElementById('moduleWorkspaceTitle').textContent = schema.title;
    document.getElementById('moduleWorkspaceSubtitle').textContent = schema.subtitle;

    ensureExportButtons();
    ensureTaskTabsBar();
    ensureIntegrationTabsBar();
    syncTabStyles(mod);
    renderTable();
  }

  function buildFormFields(schema, record = null) {
    const container = document.getElementById('moduleFormFields');
    if (!container) return;

    container.innerHTML = schema.fields
      .map((f) => {
        const id = `mod_f_${f.key}`;
        const req = f.required ? 'required' : '';

        if (f.type === 'file') {
          const existingLink = record?.doc_url && isSafeUrl(record.doc_url)
            ? `<div class="mt-1.5 flex items-center justify-between gap-2 text-xs text-slate-600 bg-slate-50 border border-slate-200 rounded-lg px-2.5 py-1.5">
                 <span class="truncate">Mevcut: <strong>${esc(record.doc_name || 'Doküman')}</strong></span>
                 <a href="${esc(record.doc_url)}" target="_blank" rel="noopener noreferrer" download="${esc(record.doc_name || 'dokuman')}"
                    class="text-indigo-600 hover:underline font-semibold shrink-0">İndir</a>
               </div>`
            : '';
          return `
            <div>
              <label for="${id}" class="block text-xs font-semibold text-slate-700 mb-1">${esc(f.label)}</label>
              <input id="${id}" name="${f.key}" type="file"
                accept=".pdf,.doc,.docx,.xls,.xlsx,.ppt,.pptx,.txt,.csv,.zip,.rar,.png,.jpg,.jpeg"
                class="w-full px-3 py-2 text-xs border border-slate-300 rounded-xl bg-white file:mr-3 file:py-1.5 file:px-3 file:rounded-lg file:border-0 file:text-xs file:font-semibold file:bg-indigo-50 file:text-indigo-700 hover:file:bg-indigo-100 cursor-pointer">
              ${existingLink}
            </div>`;
        }

        if (f.type === 'checkbox') {
          const checked = f.key === 'completed'
            ? (currentModule === 'projects' ? isProjectCompleted(record) : isTaskCompleted(record))
            : Boolean(record?.[f.key]);
          return `
            <label class="flex items-center gap-2.5 p-3 rounded-xl border border-slate-200 bg-slate-50 cursor-pointer">
              <input id="${id}" name="${f.key}" type="checkbox" ${checked ? 'checked' : ''}
                class="w-4 h-4 rounded text-indigo-600 focus:ring-indigo-500 border-slate-300 cursor-pointer">
              <span class="text-xs font-semibold text-slate-700">${esc(f.label)}</span>
            </label>`;
        }

        const rawVal = record ? record[f.key] : '';
        const val = f.key === 'scope_type'
          ? (record ? getIntegrationScope(record) : (integrationTab === 'external' ? 'Kurum Dışı' : 'Kurum İçi'))
          : (f.type === 'datetime-local'
            ? toDatetimeLocal(rawVal)
            : (rawVal ?? (f.key === 'active_env' ? 'test' : '')));

        if (f.type === 'textarea') {
          return `
            <div>
              <label for="${id}" class="block text-xs font-semibold text-slate-700 mb-1">${esc(f.label)}</label>
              <textarea id="${id}" name="${f.key}" rows="3" ${req}
                class="w-full px-3.5 py-2.5 text-sm border border-slate-300 rounded-xl">${esc(val)}</textarea>
            </div>`;
        }
        if (f.type === 'select') {
          const opts = f.options
            .map((o) => `<option value="${esc(o)}" ${String(val) === o ? 'selected' : ''}>${esc(o)}</option>`)
            .join('');
          return `
            <div>
              <label for="${id}" class="block text-xs font-semibold text-slate-700 mb-1">${esc(f.label)}</label>
              <select id="${id}" name="${f.key}" class="w-full px-3.5 py-2.5 text-sm border border-slate-300 rounded-xl bg-white">${opts}</select>
            </div>`;
        }
        const extra = f.type === 'number'
          ? `min="${f.min ?? 0}" max="${f.max ?? 100}"`
          : (f.placeholder ? `placeholder="${esc(f.placeholder)}"` : '');
        return `
          <div>
            <label for="${id}" class="block text-xs font-semibold text-slate-700 mb-1">${esc(f.label)}</label>
            <input id="${id}" name="${f.key}" type="${f.type}" value="${esc(val)}" ${req} ${extra}
              class="w-full px-3.5 py-2.5 text-sm border border-slate-300 rounded-xl">
          </div>`;
      })
      .join('');
  }

  function toDatetimeLocal(val) {
    if (!val) return '';
    const d = new Date(val);
    if (isNaN(d.getTime())) return '';
    const pad = (n) => String(n).padStart(2, '0');
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
  }

  function openModal(record = null) {
    const schema = SCHEMAS[currentModule];
    if (!schema) return;
    editingId = record?.id ?? null;
    document.getElementById('moduleModalTitle').textContent =
      editingId ? `${schema.title} — Düzenle` : `${schema.title} — Yeni Kayıt`;
    buildFormFields(schema, record);
    const modal = document.getElementById('moduleModal');
    modal?.classList.remove('hidden');
    modal?.classList.add('flex');
  }

  function closeModal() {
    const modal = document.getElementById('moduleModal');
    modal?.classList.add('hidden');
    modal?.classList.remove('flex');
    editingId = null;
  }

  function readPayload(schema) {
    const payload = {};
    schema.fields.forEach((f) => {
      if (f.type === 'file') return;
      const el = document.getElementById(`mod_f_${f.key}`);
      if (!el) return;
      if (f.type === 'checkbox') {
        payload[f.key] = Boolean(el.checked);
        return;
      }
      const val = el.value;
      if (f.type === 'number') payload[f.key] = val === '' ? 0 : parseInt(val, 10);
      else if (f.type === 'date' || f.type === 'datetime-local') payload[f.key] = val ? (f.type === 'datetime-local' ? new Date(val).toISOString() : val) : null;
      else payload[f.key] = String(val).trim();
    });
    if (currentModule === 'tasks') {
      if (payload.completed) {
        payload.status = 'Tamamlandı';
      } else if (payload.status === 'Tamamlandı') {
        payload.status = 'Devam Ediyor';
      }
    }
    if (currentModule === 'projects') {
      if (payload.completed) {
        payload.status = 'Tamamlandı';
        payload.progress = 100;
      } else if (payload.status === 'Tamamlandı') {
        payload.status = 'Devam Ediyor';
      }
    }
    if (currentModule === 'personnel') {
      payload.module = payload.module || null;
      payload.is_active = String(payload.status || '').toLocaleLowerCase('tr-TR') !== 'pasif';
    }
    if (currentModule === 'integrations') {
      payload.scope_type = payload.scope_type === 'Kurum Dışı' ? 'Kurum Dışı' : 'Kurum İçi';
      payload.test_url = payload.test_url || null;
      payload.prod_url = payload.prod_url || null;
      payload.active_env = payload.active_env === 'prod' ? 'prod' : 'test';
      for (const key of ['test_url', 'prod_url']) {
        if (payload[key] && !isSafeUrl(payload[key])) {
          throw new Error(`${key === 'test_url' ? 'Test URL' : 'Canlı URL'} http:// veya https:// ile başlamalıdır.`);
        }
      }
    }
    return payload;
  }

  document.addEventListener('change', async (e) => {
    const projCb = e.target.closest('[data-project-toggle]');
    if (projCb && currentModule === 'projects') {
      const id = projCb.dataset.projectToggle;
      const done = projCb.checked;
      const existing = getRows('projects').find((r) => String(r.id) === String(id));
      if (!existing) return;

      const nextStatus = done ? 'Tamamlandı' : (existing.status === 'Tamamlandı' ? 'Devam Ediyor' : (existing.status || 'Devam Ediyor'));
      projCb.disabled = true;

      try {
        const updatePatch = {
          completed: done,
          status: nextStatus
        };
        if (done) updatePatch.progress = 100;

        const res = await window.KKYModules?.updateItem?.('projects', id, updatePatch);
        if (res?.ok === false) {
          projCb.checked = !done;
          notifyError(res.error || 'Proje durumu güncellenemedi.');
          return;
        }

        const merged = { ...existing, ...updatePatch, ...(res?.data || {}) };
        if (done) {
          await promoteCompletedProject(merged, true);
        } else {
          notifyInfo('Proje durumu güncellendi.');
          renderTable();
          window.KKYDashboard?.refresh?.({ source: 'projects-toggle' });
        }
      } catch (err) {
        projCb.checked = !done;
        notifyError(err?.message || 'Proje durumu güncellenemedi.');
      } finally {
        projCb.disabled = false;
      }
      return;
    }

    const cb = e.target.closest('[data-task-toggle]');
    if (!cb || currentModule !== 'tasks') return;

    const id = cb.dataset.taskToggle;
    const done = cb.checked;
    const existing = getRows('tasks').find((r) => String(r.id) === String(id));
    if (!existing) return;

    const nextStatus = done ? 'Tamamlandı' : (existing.status === 'Tamamlandı' ? 'Devam Ediyor' : (existing.status || 'Açık'));
    cb.disabled = true;

    try {
      const res = await window.KKYModules?.updateItem?.('tasks', id, {
        completed: done,
        status: nextStatus
      });
      if (res?.ok === false) {
        cb.checked = !done;
        notifyError(res.error || 'Görev durumu güncellenemedi.');
        return;
      }
      notifyInfo(done ? 'Görev "Tamamlananlar" alanına taşındı.' : 'Görev "Aktif Görevler" alanına geri alındı.');
      renderTable();
      window.KKYDashboard?.refresh?.({ source: 'tasks-toggle' });
    } catch (err) {
      cb.checked = !done;
      notifyError(err?.message || 'Görev durumu güncellenemedi.');
    } finally {
      cb.disabled = false;
    }
  });

  document.addEventListener('keydown', (e) => {
    if (e.key !== 'Escape') return;
    if (pendingDelete) { closeDeleteConfirm(); return; }
    const detailModal = document.getElementById('kkyDetailModal');
    if (detailModal && !detailModal.classList.contains('hidden')) closeDetailModal();
  });

  document.addEventListener('click', async (e) => {
    const sortTh = e.target.closest('[data-ui-sort]');
    if (sortTh && currentModule) {
      const col = Number(sortTh.dataset.uiSort);
      const prev = moduleSortState.get(currentModule);
      const dir = prev && prev.col === col && prev.dir === 'asc' ? 'desc' : 'asc';
      moduleSortState.set(currentModule, { col, dir });
      renderTable();
      return;
    }

    const taskTabBtn = e.target.closest('[data-task-tab]');
    if (taskTabBtn) {
      taskTab = taskTabBtn.dataset.taskTab === 'completed' ? 'completed' : 'active';
      renderTable();
      return;
    }

    const integrationTabBtn = e.target.closest('[data-integration-tab]');
    if (integrationTabBtn) {
      integrationTab = integrationTabBtn.dataset.integrationTab === 'external' ? 'external' : 'internal';
      renderTable();
      return;
    }

    if (e.target.closest('#btnModuleExportCsv')) {
      if (currentModule) exportModuleCsv(currentModule);
      return;
    }
    if (e.target.closest('#btnModuleExportPdf')) {
      if (currentModule) exportModulePdf(currentModule);
      return;
    }

    const tabBtn = e.target.closest('[data-module-tab]');
    if (tabBtn) {
      const mod = tabBtn.dataset.moduleTab;
      if (mod === 'overview') showOverview();
      else if (SCHEMAS[mod]) showModule(mod);
      return;
    }

    const dashCard = e.target.closest('[data-dashboard-nav]');
    if (dashCard) {
      const target = dashCard.dataset.dashboardNav;
      if (target === 'overview') showOverview();
      else if (SCHEMAS[target]) showModule(target);
      return;
    }

    if (e.target.closest('#btnModuleAdd')) { openModal(null); return; }
    if (e.target.closest('#btnCloseModuleModal, #btnCancelModuleModal')) { closeModal(); return; }
    if (e.target.closest('[data-detail-close]') || e.target.id === 'kkyDetailModal') { closeDetailModal(); return; }

    const copyBtn = e.target.closest('[data-copy-url]');
    if (copyBtn) {
      try {
        await navigator.clipboard?.writeText(copyBtn.dataset.copyUrl || '');
        notifyInfo('URL panoya kopyalandı.');
      } catch {
        notifyError('URL kopyalanamadı.');
      }
      return;
    }

    const detailEditBtn = e.target.closest('#kkyDetailEditBtn');
    if (detailEditBtn) {
      const mod = detailEditBtn.dataset.detailEditMod;
      const id = detailEditBtn.dataset.detailEditId;
      const row = getRows(mod).find((r) => String(r.id) === String(id));
      closeDetailModal();
      if (row) { currentModule = mod; openModal(row); }
      return;
    }

    const detailBtn = e.target.closest('[data-mod-detail]');
    if (detailBtn) {
      if (!currentModule) return;
      const row = getRows(currentModule).find((r) => r?.id != null && String(r.id) === String(detailBtn.dataset.modDetail));
      if (row) openDetailModal(currentModule, row);
      return;
    }

    const editBtn = e.target.closest('[data-mod-edit]');
    if (editBtn) {
      if (!currentModule) return;
      const row = getRows(currentModule).find((r) => r?.id != null && String(r.id) === String(editBtn.dataset.modEdit));
      if (row) openModal(row);
      return;
    }

    const delBtn = e.target.closest('[data-mod-del]');
    if (delBtn) {
      if (!currentModule) return;
      const row = getRows(currentModule).find((r) => r?.id != null && String(r.id) === String(delBtn.dataset.modDel));
      if (row) openDeleteConfirm(currentModule, row);
      return;
    }

    if (e.target.closest('#kkyConfirmNoBtn') || e.target.id === 'kkyConfirmModal') { closeDeleteConfirm(); return; }

    if (e.target.closest('#kkyConfirmYesBtn')) {
      if (!pendingDelete) return;
      const { mod, id } = pendingDelete;
      const yesBtn = e.target.closest('#kkyConfirmYesBtn');
      if (yesBtn) yesBtn.disabled = true;
      try {
        const res = mod === 'personnel'
          ? await window.KKYPersonnel?.remove?.(id)
          : await window.KKYModules?.removeItem?.(mod, id);
        if (res?.ok === false) { notifyError(res.error || 'Kayıt silinemedi.'); return; }
        closeDeleteConfirm();
        renderTable();
      } catch (err) {
        notifyError(err?.message || 'Silme sırasında hata oluştu.');
      } finally {
        if (yesBtn) yesBtn.disabled = false;
      }
    }
  });

  document.getElementById('moduleForm')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    if (!currentModule || isSubmitting) return;
    const modAtSubmit = currentModule;
    const schema = SCHEMAS[modAtSubmit];
    const submitBtn = e.currentTarget.querySelector('[type="submit"]');
    isSubmitting = true;
    if (submitBtn) submitBtn.disabled = true;

    try {
      const payload = readPayload(schema);

      if (modAtSubmit === 'integrations') {
        const fileInput = document.getElementById('mod_f_doc_file');
        const selectedFile = fileInput?.files?.[0];
        if (selectedFile) {
          const uploaded = await uploadIntegrationDoc(selectedFile);
          Object.assign(payload, uploaded);
        } else if (editingId) {
          const oldRow = getRows('integrations').find((r) => String(r.id) === String(editingId));
          if (oldRow) {
            payload.doc_name = oldRow.doc_name || null;
            payload.doc_url = oldRow.doc_url || null;
            payload.doc_path = oldRow.doc_path || null;
          }
        }
      }

      const res = modAtSubmit === 'personnel'
        ? (editingId ? await window.KKYPersonnel?.update?.(editingId, payload) : await window.KKYPersonnel?.create?.(payload))
        : (editingId ? await window.KKYModules?.updateItem?.(modAtSubmit, editingId, payload) : await window.KKYModules?.createItem?.(modAtSubmit, payload));
      if (res?.ok === false) { notifyError(res.error || 'Kayıt kaydedilemedi.'); return; }

      const savedRow = res?.data || { id: editingId, ...payload };
      closeModal();

      if (modAtSubmit === 'projects' && isProjectCompleted(savedRow)) {
        await promoteCompletedProject(savedRow, true);
      } else {
        renderTable();
      }
    } catch (err) {
      notifyError(err?.message || 'Kaydetme sırasında hata oluştu.');
    } finally {
      isSubmitting = false;
      if (submitBtn) submitBtn.disabled = false;
    }
  });

  document.getElementById('moduleSearchInput')?.addEventListener('input', renderTable);

  window.KKYBus?.on('data:loaded', (p) => { if (p?.module === currentModule) renderTable(); });
  window.KKYBus?.on('data:changed', (p) => { if (p?.module === currentModule) renderTable(); });
  window.KKYBus?.on('nav:navigate', (p) => {
    if (!p?.view) return;
    if (p.view === 'overview') showOverview();
    else if (SCHEMAS[p.view]) showModule(p.view);
  });

  window.KKYModulesUI = Object.freeze({ showModule, showOverview, renderTable });
})();
