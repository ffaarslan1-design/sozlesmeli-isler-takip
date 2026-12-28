(function () {
  'use strict';

  const { TABLES, PERSONNEL_MODULES } = window.KKYConfig;

  let items = [];
  let initialized = false;

  function escapeHtml(text) {
    const div = document.createElement('div');
    div.textContent = text == null ? '' : String(text);
    return div.innerHTML;
  }

  function getTableBody() {
    return document.getElementById('personnelTableBody');
  }

  function render() {
    const tbody = getTableBody();
    if (!tbody) return;

    const canWrite = window.KKYAuth?.canWrite?.() ?? false;
    const canDelete = window.KKYAuth?.canDelete?.() ?? false;

    if (items.length === 0) {
      tbody.innerHTML =
        '<tr><td colspan="6" class="py-8 text-center text-sm text-slate-400">Henüz personel kaydı bulunmuyor.</td></tr>';
      return;
    }

    tbody.innerHTML = items
      .map(
        (p, idx) => `
          <tr class="hover:bg-slate-50/90 transition-colors">
            <td class="py-3 px-3 text-center text-xs font-semibold text-slate-500">${idx + 1}</td>
            <td class="py-3 px-4 font-medium text-slate-900">${escapeHtml(p.full_name || p.name || '-')}</td>
            <td class="py-3 px-3 text-slate-600">${escapeHtml(p.title || '-')}</td>
            <td class="py-3 px-3 text-slate-600">${escapeHtml(p.module || '-')}</td>
            <td class="py-3 px-3 text-slate-600">${escapeHtml(p.email || '-')}</td>
            <td class="py-3 px-3 text-center whitespace-nowrap">
              <div class="inline-flex items-center gap-1.5">
                ${canWrite ? `<button type="button" onclick="KKYPersonnel.remove('${escapeHtml(p.id)}')" title="Sil"
                  class="${canDelete ? '' : 'hidden '}w-8 h-8 rounded-lg text-rose-600 bg-rose-50 hover:bg-rose-100 flex items-center justify-center transition cursor-pointer">
                  <i class="fa-solid fa-trash-can text-xs"></i>
                </button>` : ''}
              </div>
            </td>
          </tr>
        `
      )
      .join('');
  }

  async function load() {
    const { data, error } = await window.KKYDb.safeSelect(
      TABLES.personnel,
      '*',
      { column: 'full_name', ascending: true }
    );

    if (error) {
      console.warn('[KKYPersonnel] Okuma hatası:', error.message);
      items = [];
      render();
      return { data: [], error };
    }

    items = data || [];
    render();
    window.KKYBus?.emit('data:loaded', { module: 'personnel', count: items.length });
    return { data: items.slice(), error: null };
  }

  async function create(payload) {
    if (!window.KKYAuth?.canWrite?.()) {
      return { ok: false, error: new Error('Yazma yetkiniz yok.') };
    }

    const db = window.KKYDb.getClient();
    if (!db) return { ok: false, error: new Error('Supabase istemcisi yok.') };

    const record = {
      full_name: String(payload.full_name || '').trim(),
      title: String(payload.title || '').trim(),
      module: PERSONNEL_MODULES.includes(payload.module) ? payload.module : 'Diğer',
      email: String(payload.email || '').trim()
    };

    const { data, error } = await db.from(TABLES.personnel).insert([record]).select().single();
    if (error) {
      window.KKYAudit?.showToast(`Personel eklenemedi: ${error.message}`, 'error');
      return { ok: false, error };
    }

    items.push(data);
    render();
    window.KKYBus?.emit('data:changed', { module: 'personnel', id: data.id });
    await window.KKYAudit?.logActivity({
      action: 'Personel Eklendi',
      module: 'Personel',
      description: record.full_name,
      recordId: data.id
    });
    window.KKYAudit?.showToast('Personel kaydı eklendi.');
    return { ok: true, data };
  }

  async function remove(id) {
    if (!window.KKYAuth?.canDelete?.()) return;
    const db = window.KKYDb.getClient();
    if (!db) return;

    const target = items.find((p) => String(p.id) === String(id));
    const { error } = await db.from(TABLES.personnel).delete().eq('id', id);
    if (error) {
      window.KKYAudit?.showToast(`Personel silinemedi: ${error.message}`, 'error');
      return;
    }

    items = items.filter((p) => String(p.id) !== String(id));
    render();
    window.KKYBus?.emit('data:changed', { module: 'personnel', id });
    await window.KKYAudit?.logActivity({
      action: 'Personel Silindi',
      module: 'Personel',
      description: target?.full_name || id,
      recordId: id
    });
    window.KKYAudit?.showToast('Personel kaydı silindi.');
  }

  function init() {
    if (initialized) return;
    initialized = true;

    window.KKYBus?.on('auth:ready', () => render());
  }

  window.KKYPersonnel = Object.freeze({
    init,
    load,
    create,
    remove,
    render,
    getAll: () => items.slice()
  });
})();
