(function () {
  'use strict';

  const { TABLES, ROLE_PERMISSIONS, AUTH } = window.KKYConfig;

  let state = {
    user: null,
    profile: null,
    role: null,
    permissions: ROLE_PERMISSIONS.viewer,
    isRecoveryMode: false
  };

  function snapshot() {
    return {
      user: state.user,
      profile: state.profile ? { ...state.profile } : null,
      role: state.role,
      permissions: { ...state.permissions },
      isRecoveryMode: state.isRecoveryMode
    };
  }

  function resetState(isRecoveryMode = false) {
    state = {
      user: null,
      profile: null,
      role: null,
      permissions: ROLE_PERMISSIONS.viewer,
      isRecoveryMode
    };
  }

  async function resolveProfile(user) {
    const db = window.KKYDb.getClient();
    const { data, error } = await db
      .from(TABLES.profiles)
      .select('full_name, role')
      .eq('id', user.id)
      .single();

    if (error || !data || !ROLE_PERMISSIONS[data.role]) {
      await db.auth.signOut();
      throw new Error('Kullanıcı profili bulunamadı veya panel erişim yetkiniz yok.');
    }

    state.user = user;
    state.profile = data;
    state.role = data.role;
    state.permissions = ROLE_PERMISSIONS[data.role];
    state.isRecoveryMode = false;

    window.KKYBus?.emit('auth:ready', snapshot());
    return snapshot();
  }

  async function signIn(email, password) {
    const db = window.KKYDb.getClient();
    if (!db) throw new Error('Supabase bağlantısı kurulamadı.');

    const cleanEmail = String(email || '').trim();
    const { data, error } = await db.auth.signInWithPassword({
      email: cleanEmail,
      password
    });

    if (error || !data?.user) {
      throw new Error('Giriş başarısız: E-posta veya şifre hatalı.');
    }

    return resolveProfile(data.user);
  }

  async function requestPasswordReset(email) {
    const db = window.KKYDb.getClient();
    if (!db) throw new Error('Supabase bağlantısı kurulamadı.');

    const cleanEmail = String(email || '').trim();
    if (!cleanEmail) {
      throw new Error('Lütfen kayıtlı e-posta adresinizi girin.');
    }

    const options = AUTH?.resetRedirectUrl
      ? { redirectTo: AUTH.resetRedirectUrl }
      : undefined;

    const { error } = await db.auth.resetPasswordForEmail(cleanEmail, options);
    if (error) {
      throw new Error(error.message || 'Şifre sıfırlama bağlantısı gönderilemedi.');
    }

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
    if (error) {
      throw new Error(error.message || 'Şifre güncellenemedi.');
    }

    state.isRecoveryMode = false;
    window.KKYBus?.emit('auth:password-updated', snapshot());
    return data?.user || state.user;
  }

  async function signOut() {
    const db = window.KKYDb.getClient();
    if (db) {
      await db.auth.signOut();
    }
    resetState(false);
    window.KKYBus?.emit('auth:signed-out', snapshot());
  }

  async function initAuth(handlers = {}) {
    const db = window.KKYDb.getClient();
    if (!db) {
      const msg = 'Supabase bağlantı ayarları kontrol edilmeli.';
      handlers.onError?.(msg);
      return null;
    }

    db.auth.onAuthStateChange(async (event, session) => {
      if (event === 'PASSWORD_RECOVERY' && session?.user) {
        state.user = session.user;
        state.isRecoveryMode = true;
        window.KKYBus?.emit('auth:recovery', snapshot());
        handlers.onRecovery?.(session.user, snapshot());
        return;
      }

      if (event === 'SIGNED_OUT' || !session?.user) {
        resetState(false);
        window.KKYBus?.emit('auth:signed-out', snapshot());
        handlers.onSignedOut?.();
        return;
      }

      if (event === 'SIGNED_IN' || event === 'TOKEN_REFRESHED' || event === 'USER_UPDATED') {
        try {
          const authSnapshot = await resolveProfile(session.user);
          await handlers.onAuthenticated?.(session.user, authSnapshot);
        } catch (err) {
          handlers.onError?.(err.message);
        }
      }
    });

    const { data, error } = await db.auth.getSession();
    if (error) {
      const msg = 'Oturum bilgisi alınamadı. Yeniden giriş yapın.';
      handlers.onError?.(msg);
      return null;
    }

    if (data.session?.user) {
      try {
        const authSnapshot = await resolveProfile(data.session.user);
        await handlers.onAuthenticated?.(data.session.user, authSnapshot);
        return authSnapshot;
      } catch (err) {
        handlers.onError?.(err.message);
      }
    }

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
