(function () {
  'use strict';

  const {
    DEFAULT_SUPABASE_URL,
    DEFAULT_SUPABASE_ANON_KEY,
    STORAGE_KEYS,
    TABLES
  } = window.KKYConfig;

  let client = null;
  let lastConnectionMode = 'local';

  function readConfig() {
    try {
      const raw = localStorage.getItem(STORAGE_KEYS.sbConfig);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed?.url && parsed?.anonKey) {
          return {
            url: String(parsed.url).trim(),
            anonKey: String(parsed.anonKey).trim()
          };
        }
      }
    } catch (_) {}

    return {
      url: String(DEFAULT_SUPABASE_URL || '').trim(),
      anonKey: String(DEFAULT_SUPABASE_ANON_KEY || '').trim()
    };
  }

  function saveConfig(url, anonKey) {
    const clean = {
      url: String(url || '').trim(),
      anonKey: String(anonKey || '').trim()
    };
    if (!clean.url || !clean.anonKey) {
      return { ok: false, error: 'URL ve anahtar boş bırakılamaz.' };
    }
    try {
      localStorage.setItem(STORAGE_KEYS.sbConfig, JSON.stringify(clean));
      client = null;
      return { ok: true };
    } catch (err) {
      return { ok: false, error: err?.message || 'Ayarlar kaydedilemedi.' };
    }
  }

  function clearConfig() {
    try {
      localStorage.removeItem(STORAGE_KEYS.sbConfig);
    } catch (_) {}
    client = null;
  }

  function getClient(forceNew = false, customCfg = null) {
    if (client && !forceNew && !customCfg) return client;
    if (!window.supabase?.createClient) return null;

    const cfg = customCfg || readConfig();
    if (!cfg.url || !cfg.anonKey) return null;

    const nextClient = window.supabase.createClient(cfg.url, cfg.anonKey, {
      auth: {
        persistSession: true,
        autoRefreshToken: true,
        detectSessionInUrl: true
      }
    });

    if (!customCfg) client = nextClient;
    return nextClient;
  }

  function setConnectionMode(mode, label) {
    lastConnectionMode = mode;
    window.KKYBus?.emit('db:connection', { mode, label });
  }

  async function safeSelect(table, columns = '*', order = null) {
    const db = getClient();
    if (!db) {
      return { data: [], error: new Error('Supabase istemcisi bulunamadı.') };
    }

    try {
      let query = db.from(table).select(columns);
      if (order?.column) {
        query = query.order(order.column, { ascending: Boolean(order.ascending) });
      }
      const { data, error } = await query;
      if (error) return { data: [], error };
      return { data: Array.isArray(data) ? data : [], error: null };
    } catch (error) {
      return { data: [], error };
    }
  }

  function mapDbRowToContract(row) {
    return {
      id: row.id,
      name: row.is_adi || '',
      contractor: row.yuklenici_firma || '',
      contractAmount: Number(row.sozlesme_tutari) || 0,
      duration: row.is_suresi || '',
      contractDate: row.sozlesme_tarihi || '',
      startDate: row.baslangic_tarihi || '',
      endDate: row.bitis_tarihi || '',
      payments: Array.isArray(row.hakedisler) ? row.hakedisler : [],
      controlOrg: row.kontrol_teskilati || 'Beklemede',
      tempAccept: row.gecici_kabul || 'Beklemede',
      finalAccept: row.kesin_kabul || 'Beklemede',
      workCert: row.is_bitirme_belgesi || 'Hayır',
      guarantee: row.kesin_teminat || 'Hayır',
      completed: Boolean(row.tamamlandi)
    };
  }

  function mapContractToDbRow(item, index = 0) {
    return {
      id: item.id,
      sira_no: index + 1,
      is_adi: item.name,
      yuklenici_firma: item.contractor || '',
      sozlesme_tutari: Number(item.contractAmount) || 0,
      is_suresi: item.duration,
      sozlesme_tarihi: item.contractDate || null,
      baslangic_tarihi: item.startDate || null,
      bitis_tarihi: item.endDate || null,
      hakedisler: Array.isArray(item.payments) ? item.payments : [],
      kontrol_teskilati: item.controlOrg,
      gecici_kabul: item.tempAccept,
      kesin_kabul: item.finalAccept,
      is_bitirme_belgesi: item.workCert,
      kesin_teminat: item.guarantee,
      tamamlandi: Boolean(item.completed),
      updated_at: new Date().toISOString()
    };
  }

  function readLocalContracts(fallbackList = []) {
    try {
      const raw = localStorage.getItem(STORAGE_KEYS.contracts);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) return parsed;
      }
    } catch (_) {}
    return JSON.parse(JSON.stringify(fallbackList));
  }

  function writeLocalContracts(list) {
    try {
      localStorage.setItem(STORAGE_KEYS.contracts, JSON.stringify(list));
    } catch (_) {}
  }

  window.KKYDb = Object.freeze({
    tables: TABLES,
    readConfig,
    saveConfig,
    clearConfig,
    getClient,
    setConnectionMode,
    getConnectionMode: () => lastConnectionMode,
    safeSelect,
    mapDbRowToContract,
    mapContractToDbRow,
    readLocalContracts,
    writeLocalContracts
  });
})();
