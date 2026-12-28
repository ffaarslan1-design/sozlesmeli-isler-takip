(function () {
  'use strict';

  const { TABLES, ROLE_PERMISSIONS, AUTH } = window.KKYConfig;
  const PROFILE_CACHE_KEY = 'kky_auth_profile_cache_v1';

  let state = {
    user: null,
    profile: null,
    role: null,
    permissions: ROLE_PERMISSIONS.viewer,
    isRecoveryMode: false,
    isChecking: true
  };

  function readCachedProfile(userId) {
    try {
      const raw = sessionStorage.getItem(PROFILE_CACHE_KEY);
      if (!raw) return null;
      const parsed = JSON.parse(raw);
      if (parsed?.userId === userId && parsed?.profile && ROLE_PERMISSIONS[parsed.profile.role]) {
        return parsed.profile;
      }
    } catch (_) {}
    return null;
  }

  function writeCachedProfile(userId, profile) {
    try {
      sessionStorage.setItem(PROFILE_CACHE_KEY, JSON.stringify({ userId, profile }));
    } catch (_) {}
  }

  function clearCachedProfile() {
    try {
      sessionStorage.removeItem(PROFILE_CACHE_KEY);
    } catch (_) {}
  }

  function snapshot() {
    return {
      user: state.user,
      profile: state.profile ? { ...state.profile } : null,
      role: state.role,
      permissions: { ...state.permissions },
      isRecoveryMode: state.isRecoveryMode,
      isChecking: state.isChecking
    };
  }

  function resetState(isRecoveryMode = false, isChecking = false) {
    state = {
      user: null,
      profile: null,
      role: null,
      permissions: ROLE_PERMISSIONS.viewer,
      isRecoveryMode,
      isChecking
    };
  }

  async function fetchProfileWithRetry(db, userId) {
    for (let attempt = 0; attempt < 2; attempt += 1) {
      const { data, error } = await db
        .from(TABLES.profiles)
        .select('full_name, role')
        .eq('id', userId)
        .single();

      if (!error && data) {
        return { data, error: null, isNetworkOrRlsError: false };
      }

      const isMissingRow = error?.code === 'PGRST116';
      if (isMissingRow) {
        return { data: null, error, isNetworkOrRlsError: false };
      }

      await new Promise((r) => setTimeout(r, 250));
    }

    return { data: null, error: new Error('Profil okunamadı'), isNetworkOrRlsError: true };
  }

  async function resolveProfile(user, allowCacheFallback = true) {
    const db = window.KKYDb.getClient();
    const { data, error, isNetworkOrRlsError } = await fetchProfileWithRetry(db, user.id);

    let profile = data;

    if ((!profile || error) && allowCacheFallback && isNetworkOrRlsError) {
      profile = readCachedProfile(user.id);
    }

    if (!profile) {
      if (!isNetworkOrRlsError) {
        clearCachedProfile();
        await db.auth.signOut();
      }
      throw new Error('Kullanıcı profili bulunamadı veya panel erişim yetkiniz yok.');
    }

    if (!ROLE_PERMISSIONS[profile.role]) {
      clearCachedProfile();
      await db.auth.signOut();
      throw new Error('Bu panele erişim yetkiniz bulunmuyor.');
    }

    writeCachedProfile(user.id, profile);

    state.user = user;
    state.profile = profile;
    state.role = profile.role;
    state.permissions = ROLE_PERMISSIONS[profile.role];
    state.isRecoveryMode = false;
    state.isChecking = false;

    window.KKYBus?.emit('auth:ready', snapshot());
    return snapshot();
  }

  async function signIn(email, password) {
    const db = window.KKYDb.getClient();
    if (!db) throw new Error('Supabase bağlantısı kurulamadı.');

    state.isChecking = true;
    window.KKYBus?.emit('auth:checking', snapshot());

    const { data, error } = await db.auth.signInWithPassword({
      email: String(email || '').trim(),
      password
    });

    if (error || !data?.user) {
      state.isChecking = false;
      throw new Error('Giriş başarısız: E-posta veya şifre hatalı.');
    }

    return resolveProfile(data.user, false);
  }

  async function requestPasswordReset(email) {
    const db = window.KKYDb.getClient();
    if (!db) throw new Error('Supabase bağlantısı kurulamadı.');

    const cleanEmail = String(email || '').trim();
    if (!cleanEmail) throw new Error('Lütfen kayıtlı e-posta adresinizi girin.');

    const options = AUTH?.resetRedirectUrl ? { redirectTo: AUTH.resetRedirectUrl } : undefined;
    const { error } = await db.auth.resetPasswordForEmail(cleanEmail, options);
    if (error) throw new Error(error.message || 'Şifre sıfırlama bağlantısı gönderilemedi.');
    return true;
  }

  async function updatePassword(newPassword) {
    const db = window.KKYDb.getClient();
    if (!db) throw new Error('Supabase bağlantısı kurulamadı.');

    const minLen = AUTH?.passwordMinLength || 8;
    if (!newPassword || newPassword.length < minLen) {
      throw new Error(`Yeni şifre en az ${minLen} karakter olmalıdır.`);
    }

    const { data, error } = await db.auth.updateUser({ password: newPassword });
    if (error) throw new Error(error.message || 'Şifre güncellenemedi.');

    state.isRecoveryMode = false;
    window.KKYBus?.emit('auth:password-updated', snapshot());
    return data?.user || state.user;
  }

  async function signOut() {
    const db = window.KKYDb.getClient();
    if (db) await db.auth.signOut();
    clearCachedProfile();
    resetState(false, false);
    window.KKYBus?.emit('auth:signed-out', snapshot());
  }

  async function initAuth(handlers = {}) {
    const db = window.KKYDb.getClient();
    if (!db) {
      resetState(false, false);
      const msg = 'Supabase bağlantı ayarları kontrol edilmeli.';
      handlers.onError?.(msg);
      return null;
    }

    state.isChecking = true;
    window.KKYBus?.emit('auth:checking', snapshot());

    let handlingAuthEvent = false;

    db.auth.onAuthStateChange(async (event, session) => {
      if (event === 'PASSWORD_RECOVERY' && session?.user) {
        state.user = session.user;
        state.isRecoveryMode = true;
        state.isChecking = false;
        window.KKYBus?.emit('auth:recovery', snapshot());
        handlers.onRecovery?.(session.user, snapshot());
        return;
      }

      if (event === 'SIGNED_OUT') {
        clearCachedProfile();
        resetState(false, false);
        window.KKYBus?.emit('auth:signed-out', snapshot());
        handlers.onSignedOut?.();
        return;
      }

      if (!session?.user || handlingAuthEvent) return;

      if (event === 'SIGNED_IN' || event === 'TOKEN_REFRESHED' || event === 'INITIAL_SESSION') {
        handlingAuthEvent = true;
        try {
          const authSnapshot = await resolveProfile(session.user, true);
          await handlers.onAuthenticated?.(session.user, authSnapshot);
        } catch (err) {
          state.isChecking = false;
          handlers.onError?.(err.message);
        } finally {
          handlingAuthEvent = false;
        }
      }
    });

    const { data, error } = await db.auth.getSession();
    let session = data?.session || null;

    if (!session && !error && typeof db.auth.refreshSession === 'function') {
      const refreshed = await db.auth.refreshSession();
      session = refreshed?.data?.session || null;
    }

    if (error) {
      resetState(false, false);
      handlers.onError?.('Oturum bilgisi alınamadı. Yeniden giriş yapın.');
      return null;
    }

    if (session?.user) {
      try {
        const authSnapshot = await resolveProfile(session.user, true);
        await handlers.onAuthenticated?.(session.user, authSnapshot);
        return authSnapshot;
      } catch (err) {
        state.isChecking = false;
        handlers.onError?.(err.message);
        return null;
      }
    }

    resetState(false, false);
    window.KKYBus?.emit('auth:signed-out', snapshot());
    return null;
  }

  window.KKYAuth = Object.freeze({
    initAuth,
    signIn,
    signOut,
    requestPasswordReset,
    updatePassword,
    getState: snapshot,
    canWrite: () => Boolean(state.permissions.canWrite),
    canDelete: () => Boolean(state.permissions.canDelete),
    canManageSettings: () => Boolean(state.permissions.canManageSettings)
  });
})();
