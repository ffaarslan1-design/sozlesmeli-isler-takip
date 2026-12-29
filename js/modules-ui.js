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
      columns: ['Proje', 'Sorumlu', 'İlerleme', 'Durum', 'Bitiş Tarihi', 'İşlemler'],
      fields: [
        { key: 'name', label: 'Proje Adı *', type: 'text', required: true },
        { key: 'responsible', label: 'Sorumlu', type: 'text' },
        { key: 'status', label: 'Durum', type: 'select', options: ['Planlandı', 'Devam Ediyor', 'Beklemede', 'Tamamlandı'] },
        { key: 'progress', label: 'İlerleme (%)', type: 'number', min: 0, max: 100 },
        { key: 'start_date', label: 'Başlangıç Tarihi', type: 'date' },
        { key: 'end_date', label: 'Bitiş Tarihi', type: 'date' },
        { key: 'description', label: 'Açıklama', type: 'textarea' }
      ],
      rowCells: (r) => [
        esc(r.name || '-'),
        esc(r.responsible || '-'),
        `${Number(r.progress) || 0}%`,
        statusBadge(r.status || 'Devam Ediyor'),
        esc(formatDate(r.end_date))
      ]
    },
    integrations: {
      title: 'Entegrasyonlar',
      subtitle: 'Kurum içi ve dış servis entegrasyonları',
      columns: ['Entegrasyon', 'Kaynak → Hedef', 'Kurum', 'Teknik Sorumlu', 'Durum', 'İşlemler'],
      fields: [
        { key: 'name', label: 'Entegrasyon Adı *', type: 'text', required: true },
        { key: 'source_system', label: 'Kaynak Sistem', type: 'text' },
        { key: 'target_system', label: 'Hedef Sistem', type: 'text' },
        { key: 'institution', label: 'Kurum', type: 'text' },
        { key: 'technical_responsible', label: 'Teknik Sorumlu', type: 'text' },
        { key: 'test_url', label: 'Test URL', type: 'url', placeholder: 'https://test...' },
        { key: 'prod_url', label: 'Canlı URL', type: 'url', placeholder: 'https://...' },
        { key: 'active_env', label: 'Aktif Ortam', type: 'select', options: ['test', 'prod'] },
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

        return [
          `<div>${esc(r.name || '-')}</div>${urlLine}`,
          esc(`${r.source_system || '-'} → ${r.target_system || '-'}`),
          esc(r.institution || '-'),
          esc(r.technical_responsible || '-'),
          statusBadge(r.status || 'Aktif')
        ];
      }
    },
    tasks: {
      title: 'Görevler',
      subtitle: 'Açık ve takip edilen şube görevleri',
      columns: ['Görev', 'Sorumlu', 'Öncelik', 'Durum', 'Termin Tarihi', 'İşlemler'],
      fields: [
        { key: 'title', label: 'Görev Başlığı *', type: 'text', required: true },
        { key: 'responsible', label: 'Sorumlu', type: 'text' },
        { key: 'priority', label: 'Öncelik', type: 'select', options: ['Düşük', 'Orta', 'Yüksek', 'Kritik'] },
        { key: 'status', label: 'Durum', type: 'select', options: ['Açık', 'Devam Ediyor', 'Beklemede', 'Tamamlandı'] },
        { key: 'due_date', label: 'Termin Tarihi', type: 'date' },
        { key: 'description', label: 'Açıklama', type: 'textarea' }
      ],
      rowCells: (r) => [
        esc(r.title || '-'),
        esc(r.responsible || '-'),
        esc(r.priority || 'Orta'),
        statusBadge(r.status || 'Açık'),
        esc(formatDate(r.due_date))
      ]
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
  let editingId = null;
  let isSubmitting = false;

  function esc(v) {
    const d = document.createElement('div');
    d.textContent = v == null ? '' : String(v);
    return d.innerHTML;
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

  function toDatetimeLocal(val) {
    if (!val) return '';
    const d = new Date(val);
    if (isNaN(d.getTime())) return '';
    const pad = (n) => String(n).padStart(2, '0');
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
  }

  function statusBadge(status) {
    const s = String(status || '').toLocaleLowerCase('tr-TR');
    let cls = 'bg-indigo-50 text-indigo-700';
    if (s.includes('tamam') || s === 'aktif') cls = 'bg-emerald-50 text-emerald-700';
    else if (s.includes('bekle') || s.includes('bakım') || s.includes('test') || s.includes('izin')) cls = 'bg-amber-50 text-amber-700';
    else if (s.includes('sorun') || s.includes('pasif')) cls = 'bg-rose-50 text-rose-700';
    return `<span class="px-2.5 py-1 text-xs font-semibold rounded-full ${cls}">${esc(status)}</span>`;
  }

  function getRows(mod) {
    if (mod === 'personnel') {
      return window.KKYPersonnel?.getAll?.() || window.KKYModules?.getItems?.('personnel') || [];
    }
    return window.KKYModules?.getItems?.(mod) || [];
  }

  function syncTabStyles(activeKey) {
    document.querySelectorAll('[data-module-tab]').forEach((btn) => {
      const active = btn.dataset.moduleTab === activeKey;
      btn.classList.toggle('bg-indigo-600', active);
      btn.classList.toggle('text-white', active);
      btn.classList.toggle('text-slate-600', !active);
    });
  }

  function renderTable() {
    if (!currentModule) return;
    const schema = SCHEMAS[currentModule];
    const head = document.getElementById('moduleTableHead');
    const body = document.getElementById('moduleTableBody');
    const q = (document.getElementById('moduleSearchInput')?.value || '').trim().toLocaleLowerCase('tr-TR');
    const canWrite = window.KKYAuth?.canWrite?.() ?? false;
    const canDelete = window.KKYAuth?.canDelete?.() ?? false;

    if (head) {
      head.innerHTML = schema.columns
        .map((c, i) => `<th class="py-3 px-4 ${i === schema.columns.length - 1 ? 'text-center' : ''}">${esc(c)}</th>`)
        .join('');
    }

    const rows = getRows(currentModule).filter((r) => {
      if (!q) return true;
      return JSON.stringify(r).toLocaleLowerCase('tr-TR').includes(q);
    });

    if (!body) return;
    if (rows.length === 0) {
      body.innerHTML = `<tr><td colspan="${schema.columns.length}" class="py-10 text-center text-slate-400">Kayıt bulunamadı.</td></tr>`;
      return;
    }

    body.innerHTML = rows
      .map((r) => {
        const cells = schema
          .rowCells(r)
          .map((html, i) => `<td class="py-3 px-4 ${i === 0 ? 'font-medium text-slate-900' : 'text-slate-600'}">${html}</td>`)
          .join('');
        return `
          <tr class="hover:bg-slate-50">
            ${cells}
            <td class="py-3 px-4 text-center whitespace-nowrap">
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
    const schema = SCHEMAS[mod];

    document.getElementById('kkyOverviewSection')?.classList.add('hidden');
    document.getElementById('contractsStatsSection')?.classList.add('hidden');
    document.getElementById('contractsTableSection')?.classList.add('hidden');

    const ws = document.getElementById('moduleWorkspace');
    ws?.classList.remove('hidden');
    document.getElementById('moduleWorkspaceTitle').textContent = schema.title;
    document.getElementById('moduleWorkspaceSubtitle').textContent = schema.subtitle;

    syncTabStyles(mod);
    renderTable();
  }

  function buildFormFields(schema, record = null) {
    const container = document.getElementById('moduleFormFields');
    if (!container) return;

    container.innerHTML = schema.fields
      .map((f) => {
        const rawVal = record ? record[f.key] : '';
        const val = f.type === 'datetime-local'
          ? toDatetimeLocal(rawVal)
          : (rawVal ?? (f.key === 'active_env' ? 'test' : ''));
        const req = f.required ? 'required' : '';
        const id = `mod_f_${f.key}`;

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
              <select id="${id}" name="${f.key}" class="w-full px-3 py-2.5 text-sm border border-slate-300 rounded-xl bg-white">${opts}</select>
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
      const el = document.getElementById(`mod_f_${f.key}`);
      if (!el) return;
      const val = el.value;
      if (f.type === 'number') {
        payload[f.key] = val === '' ? 0 : parseInt(val, 10);
      } else if (f.type === 'date' || f.type === 'datetime-local') {
        payload[f.key] = val ? (f.type === 'datetime-local' ? new Date(val).toISOString() : val) : null;
      } else {
        payload[f.key] = String(val).trim();
      }
    });
    if (currentModule === 'personnel') {
      payload.module = payload.module || null;
      payload.is_active = String(payload.status || '').toLocaleLowerCase('tr-TR') !== 'pasif';
    }
    if (currentModule === 'integrations') {
      payload.test_url = payload.test_url || null;
      payload.prod_url = payload.prod_url || null;
      payload.active_env = payload.active_env === 'prod' ? 'prod' : 'test';

      for (const key of ['test_url', 'prod_url']) {
        if (payload[key] && !/^https?:\/\//i.test(payload[key])) {
          throw new Error(`${key === 'test_url' ? 'Test URL' : 'Canlı URL'} http:// veya https:// ile başlamalıdır.`);
        }
      }
    }
    return payload;
  }

  function notifyError(msg) {
    console.error('[KKYModulesUI]', msg);
    if (typeof window.showToast === 'function') window.showToast(msg, 'error');
    else if (typeof window.KKYToast?.error === 'function') window.KKYToast.error(msg);
  }

  document.addEventListener('click', async (e) => {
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

    if (e.target.closest('#btnModuleAdd')) {
      openModal(null);
      return;
    }

    if (e.target.closest('#btnCloseModuleModal, #btnCancelModuleModal')) {
      closeModal();
      return;
    }

    const editBtn = e.target.closest('[data-mod-edit]');
    if (editBtn) {
      const row = getRows(currentModule).find((r) => String(r.id) === String(editBtn.dataset.modEdit));
      if (row) openModal(row);
      return;
    }

    const delBtn = e.target.closest('[data-mod-del]');
    if (delBtn) {
      const id = delBtn.dataset.modDel;
      try {
        const res = currentModule === 'personnel'
          ? await window.KKYPersonnel?.remove?.(id)
          : await window.KKYModules?.removeItem?.(currentModule, id);
        if (res?.ok === false) {
          notifyError(res.error || 'Kayıt silinemedi.');
          return;
        }
        renderTable();
      } catch (err) {
        notifyError(err?.message || 'Silme sırasında hata oluştu.');
      }
    }
  });

  document.getElementById('moduleForm')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    if (!currentModule || isSubmitting) return;

    const schema = SCHEMAS[currentModule];
    const submitBtn = e.currentTarget.querySelector('[type="submit"]');

    isSubmitting = true;
    if (submitBtn) submitBtn.disabled = true;

    try {
      const payload = readPayload(schema);
      const res = currentModule === 'personnel'
        ? (editingId
            ? await window.KKYPersonnel?.update?.(editingId, payload)
            : await window.KKYPersonnel?.create?.(payload))
        : (editingId
            ? await window.KKYModules?.updateItem?.(currentModule, editingId, payload)
            : await window.KKYModules?.createItem?.(currentModule, payload));

      if (res?.ok === false) {
        notifyError(res.error || 'Kayıt kaydedilemedi.');
        return;
      }

      closeModal();
      renderTable();
    } catch (err) {
      notifyError(err?.message || 'Kaydetme sırasında hata oluştu.');
    } finally {
      isSubmitting = false;
      if (submitBtn) submitBtn.disabled = false;
    }
  });

  document.getElementById('moduleSearchInput')?.addEventListener('input', renderTable);

  window.KKYBus?.on('data:loaded', (p) => {
    if (p?.module === currentModule) renderTable();
  });
  window.KKYBus?.on('data:changed', (p) => {
    if (p?.module === currentModule) renderTable();
  });
  window.KKYBus?.on('nav:navigate', (p) => {
    if (!p?.view) return;
    if (p.view === 'overview') showOverview();
    else if (SCHEMAS[p.view]) showModule(p.view);
  });

  window.KKYModulesUI = Object.freeze({ showModule, showOverview, renderTable });
})();
```[cite: 3]

**Ek bir ufak düzeltme:** `submit` olayında `readPayload(schema)` artık `try` bloğunun içine alındı; böylece URL hatası çıkarsa `submitBtn.disabled` durumu `finally` içinde güvenle sıfırlanır[cite: 3].

Bunu yerine koyduktan sonra bir test kaydı açıp kaydetmeyi dene; eğer `modules.js` veya `db.js` tarafında alanları filtreleyen/yok sayan bir yer varsa oraya geçeriz.
