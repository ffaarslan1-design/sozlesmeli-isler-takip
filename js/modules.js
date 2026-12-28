(function () {
  'use strict';

  const { TABLES } = window.KKYConfig;

  const MODULE_META = Object.freeze({
    applications: { table: TABLES.applications, label: 'Uygulama', orderBy: 'created_at' },
    projects: { table: TABLES.projects, label: 'Proje', orderBy: 'created_at' },
    integrations: { table: TABLES.integrations, label: 'Entegrasyon', orderBy: 'created_at' },
    tasks: { table: TABLES.tasks, label: 'Görev', orderBy: 'created_at' },
    meetings: { table: TABLES.meetings, label: 'Toplantı', orderBy: 'created_at' }
  });

  const store = {
    applications: [],
    projects: [],
    integrations: [],
    tasks: [],
    meetings: []
  };

  function getMeta(moduleKey) {
    return MODULE_META[moduleKey] || null;
  }

  async function loadModule(moduleKey) {
    const meta = getMeta(moduleKey);
    if (!meta) return { data: [], error: new Error(`Geçersiz modül: ${moduleKey}`) };

    const { data, error } = await window.KKYDb.safeSelect(
      meta.table,
      '*',
      { column: meta.orderBy, ascending: false }
    );

    if (error) {
      console.warn(`[KKYModules:${moduleKey}] Okuma hatası:`, error.message);
      store[moduleKey] = [];
      return { data: [], error };
    }

    store[moduleKey] = data || [];
    window.KKYBus?.emit('data:loaded', { module: moduleKey, count: store[moduleKey].length });
    return { data: store[moduleKey].slice(), error: null };
  }

  async function loadAll() {
    const keys = Object.keys(MODULE_META);
    await Promise.all(keys.map((key) => loadModule(key)));
    return getCounts();
  }

  async function createItem(moduleKey, payload) {
    const meta = getMeta(moduleKey);
    if (!meta) return { ok: false, error: new Error(`Geçersiz modül: ${moduleKey}`) };
    if (!window.KKYAuth?.canWrite?.()) {
      return { ok: false, error: new Error('Yazma yetkiniz yok.') };
    }

    const db = window.KKYDb.getClient();
    if (!db) return { ok: false, error: new Error('Supabase istemcisi yok.') };

    const { data, error } = await db.from(meta.table).insert([payload]).select().single();
    if (error) {
      window.KKYAudit?.showToast(`${meta.label} eklenemedi: ${error.message}`, 'error');
      return { ok: false, error };
    }

    store[moduleKey].unshift(data);
    window.KKYBus?.emit('data:changed', { module: moduleKey, id: data.id });
    await window.KKYAudit?.logActivity({
      action: `${meta.label} Eklendi`,
      module: meta.label,
      description: data.name || data.title || String(data.id),
      recordId: data.id
    });
    window.KKYAudit?.showToast(`${meta.label} eklendi.`);
    return { ok: true, data };
  }

  async function updateItem(moduleKey, id, patch) {
    const meta = getMeta(moduleKey);
    if (!meta) return { ok: false, error: new Error(`Geçersiz modül: ${moduleKey}`) };
    if (!window.KKYAuth?.canWrite?.()) {
      return { ok: false, error: new Error('Yazma yetkiniz yok.') };
    }

    const db = window.KKYDb.getClient();
    if (!db) return { ok: false, error: new Error('Supabase istemcisi yok.') };

    const { data, error } = await db
      .from(meta.table)
      .update(patch)
      .eq('id', id)
      .select()
      .single();

    if (error) {
      window.KKYAudit?.showToast(`${meta.label} güncellenemedi: ${error.message}`, 'error');
      return { ok: false, error };
    }

    const idx = store[moduleKey].findIndex((item) => String(item.id) === String(id));
    if (idx !== -1) store[moduleKey][idx] = data;

    window.KKYBus?.emit('data:changed', { module: moduleKey, id });
    await window.KKYAudit?.logActivity({
      action: `${meta.label} Güncellendi`,
      module: meta.label,
      description: data.name || data.title || String(id),
      recordId: id
    });
    window.KKYAudit?.showToast(`${meta.label} güncellendi.`);
    return { ok: true, data };
  }

  async function removeItem(moduleKey, id) {
    const meta = getMeta(moduleKey);
    if (!meta) return { ok: false, error: new Error(`Geçersiz modül: ${moduleKey}`) };
    if (!window.KKYAuth?.canDelete?.()) {
      return { ok: false, error: new Error('Silme yetkiniz yok.') };
    }

    const db = window.KKYDb.getClient();
    if (!db) return { ok: false, error: new Error('Supabase istemcisi yok.') };

    const target = store[moduleKey].find((item) => String(item.id) === String(id));
    const { error } = await db.from(meta.table).delete().eq('id', id);
    if (error) {
      window.KKYAudit?.showToast(`${meta.label} silinemedi: ${error.message}`, 'error');
      return { ok: false, error };
    }

    store[moduleKey] = store[moduleKey].filter((item) => String(item.id) !== String(id));
    window.KKYBus?.emit('data:changed', { module: moduleKey, id });
    await window.KKYAudit?.logActivity({
      action: `${meta.label} Silindi`,
      module: meta.label,
      description: target?.name || target?.title || String(id),
      recordId: id
    });
    window.KKYAudit?.showToast(`${meta.label} silindi.`);
    return { ok: true };
  }

  function getItems(moduleKey) {
    return Array.isArray(store[moduleKey]) ? store[moduleKey].slice() : [];
  }

  function getCounts() {
    return Object.keys(MODULE_META).reduce((acc, key) => {
      acc[key] = store[key].length;
      return acc;
    }, {});
  }

  window.KKYModules = Object.freeze({
    loadModule,
    loadAll,
    createItem,
    updateItem,
    removeItem,
    getItems,
    getCounts
  });
})();
