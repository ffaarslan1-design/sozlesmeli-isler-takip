(function () {
    'use strict';

    const TABLE = 'personnel';
    let items = [];

    function getClient() {
        return window.KKYDb?.getClient?.() || window.supabaseClient || null;
    }

    function normalizeRow(row = {}) {
        const isActive =
            typeof row.is_active === 'boolean'
                ? row.is_active
                : row.status
                  ? String(row.status).toLocaleLowerCase('tr-TR') !== 'pasif'
                  : true;

        return {
            id: row.id,
            full_name: row.full_name ?? row.ad_soyad ?? row.name ?? '',
            title: row.title ?? row.unvan ?? '',
            unit: row.unit ?? row.birim ?? '',
            email: row.email ?? '',
            phone: row.phone ?? row.telefon ?? '',
            module: row.module ?? row.modul ?? '',
            is_active: isActive,
            status: isActive ? 'Aktif' : 'Pasif',
            created_at: row.created_at || null
        };
    }

    function toDbPayload(payload = {}, isUpdate = false) {
        const isActive =
            typeof payload.is_active === 'boolean'
                ? payload.is_active
                : payload.status !== undefined
                  ? String(payload.status).toLocaleLowerCase('tr-TR') !== 'pasif'
                  : true;

        const row = {
            full_name: String(payload.full_name ?? payload.ad_soyad ?? payload.name ?? '').trim(),
            title: String(payload.title ?? payload.unvan ?? '').trim() || null,
            unit: String(payload.unit ?? payload.birim ?? '').trim() || null,
            email: String(payload.email ?? '').trim() || null,
            phone: String(payload.phone ?? payload.telefon ?? '').trim() || null,
            module: String(payload.module ?? payload.modul ?? '').trim() || null,
            is_active: isActive
        };

        if (!isUpdate && payload.id) {
            row.id = payload.id;
        }
        return row;
    }

    async function load() {
        const sb = getClient();
        if (!sb) return [];

        const { data, error } = await sb
            .from(TABLE)
            .select('*')
            .order('created_at', { ascending: false });

        if (error) {
            console.error('[KKYPersonnel] Okuma hatası:', error.message);
            window.KKYAudit?.showToast?.(`Personel okuma hatası: ${error.message}`, 'error');
            return items;
        }

        items = (data || []).map(normalizeRow);
        window.KKYBus?.emit?.('data:loaded', { module: 'personnel', items });
        return items;
    }

    async function create(payload) {
        const sb = getClient();
        if (!sb) return { ok: false, error: 'Supabase bağlantısı yok.' };

        const row = toDbPayload(payload, false);
        const { data, error } = await sb.from(TABLE).insert(row).select().single();

        if (error) {
            console.error('[KKYPersonnel] Ekleme hatası:', error.message);
            window.KKYAudit?.showToast?.(`Personel eklenemedi: ${error.message}`, 'error');
            return { ok: false, error: error.message };
        }

        const created = normalizeRow(data);
        items.unshift(created);
        window.KKYBus?.emit?.('data:changed', { module: 'personnel', id: created.id });
        await window.KKYAudit?.logActivity?.({
            action: 'Personel Eklendi',
            module: 'Personel',
            description: created.full_name,
            recordId: created.id
        });
        return { ok: true, data: created };
    }

    async function update(id, payload) {
        const sb = getClient();
        if (!sb) return { ok: false, error: 'Supabase bağlantısı yok.' };

        const row = toDbPayload(payload, true);
        const { data, error } = await sb
            .from(TABLE)
            .update(row)
            .eq('id', id)
            .select()
            .single();

        if (error) {
            console.error('[KKYPersonnel] Güncelleme hatası:', error.message);
            window.KKYAudit?.showToast?.(`Personel güncellenemedi: ${error.message}`, 'error');
            return { ok: false, error: error.message };
        }

        const updated = normalizeRow(data);
        const idx = items.findIndex((x) => String(x.id) === String(id));
        if (idx !== -1) items[idx] = updated;
        window.KKYBus?.emit?.('data:changed', { module: 'personnel', id: updated.id });
        await window.KKYAudit?.logActivity?.({
            action: 'Personel Güncellendi',
            module: 'Personel',
            description: updated.full_name,
            recordId: updated.id
        });
        return { ok: true, data: updated };
    }

    async function remove(id) {
        const sb = getClient();
        if (!sb) return { ok: false, error: 'Supabase bağlantısı yok.' };

        const target = items.find((x) => String(x.id) === String(id));
        const { error } = await sb.from(TABLE).delete().eq('id', id);

        if (error) {
            console.error('[KKYPersonnel] Silme hatası:', error.message);
            window.KKYAudit?.showToast?.(`Personel silinemedi: ${error.message}`, 'error');
            return { ok: false, error: error.message };
        }

        items = items.filter((x) => String(x.id) !== String(id));
        window.KKYBus?.emit?.('data:changed', { module: 'personnel', id });
        await window.KKYAudit?.logActivity?.({
            action: 'Personel Silindi',
            module: 'Personel',
            description: target?.full_name || String(id),
            recordId: String(id)
        });
        return { ok: true };
    }

    window.KKYPersonnel = {
        init() {
            return this;
        },
        load,
        create,
        update,
        remove,
        getAll() {
            return items;
        }
    };
})();
