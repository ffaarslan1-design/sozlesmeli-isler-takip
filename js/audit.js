(function () {
  'use strict';

  const { TABLES } = window.KKYConfig;

  function escapeHtml(value) {
    const div = document.createElement('div');
    div.textContent = value == null ? '' : String(value);
    return div.innerHTML;
  }

  function showToast(message, type = 'success') {
    const container = document.getElementById('toastContainer');
    if (!container) return;

    const toast = document.createElement('div');
    const isError = type === 'error';
    const colors = isError ? 'bg-rose-600 text-white' : 'bg-slate-900 text-white';
    const icon = isError ? 'fa-circle-exclamation' : 'fa-circle-check text-emerald-400';

    toast.className = `pointer-events-auto flex items-center gap-2.5 px-4 py-3 rounded-xl shadow-lg text-sm font-medium transition-all duration-300 translate-y-2 opacity-0 ${colors}`;
    toast.innerHTML = `<i class="fa-solid ${icon}"></i><span>${escapeHtml(message)}</span>`;

    container.appendChild(toast);
    requestAnimationFrame(() => toast.classList.remove('translate-y-2', 'opacity-0'));

    setTimeout(() => {
      toast.classList.add('opacity-0', 'translate-y-2');
      setTimeout(() => toast.remove(), 300);
    }, 3000);
  }

  async function logActivity({ action, module, description, recordId = null, metadata = null }) {
    const db = window.KKYDb?.getClient();
    if (!db) return { ok: false, error: null };

    const authState = window.KKYAuth?.getState?.() || {};
    const payload = {
      action: String(action || 'İşlem').trim(),
      module: String(module || 'Sistem').trim(),
      description: String(description || '').trim(),
      record_id: recordId ? String(recordId) : null,
      actor_id: authState.user?.id || null,
      actor_name: authState.profile?.full_name || authState.user?.email || null,
      metadata: metadata || null
    };

    try {
      const { error } = await db.from(TABLES.activityLogs).insert([payload]);
      if (error) {
        console.warn('[KKYAudit] activity_logs kaydı yazılamadı:', error.message);
        return { ok: false, error };
      }
      window.KKYBus?.emit('audit:logged', payload);
      return { ok: true, error: null };
    } catch (err) {
      console.warn('[KKYAudit] activity_logs beklenmeyen hata:', err);
      return { ok: false, error: err };
    }
  }

  async function fetchRecentLogs(limit = 50) {
    const db = window.KKYDb?.getClient();
    if (!db) return { data: [], error: new Error('Supabase istemcisi yok.') };

    try {
      const { data, error } = await db
        .from(TABLES.activityLogs)
        .select('*')
        .order('created_at', { ascending: false })
        .limit(limit);

      if (error) return { data: [], error };
      return { data: Array.isArray(data) ? data : [], error: null };
    } catch (err) {
      return { data: [], error: err };
    }
  }

  window.KKYBus?.on('toast:show', (payload) => {
    if (payload?.message) {
      showToast(payload.message, payload.type || 'success');
    }
  });

  window.KKYBus?.on('audit:record', (payload) => {
    if (payload?.action || payload?.description) {
      logActivity(payload);
    }
  });

  window.KKYAudit = Object.freeze({
    showToast,
    logActivity,
    fetchRecentLogs
  });
})();
