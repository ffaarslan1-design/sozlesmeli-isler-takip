(function () {
  'use strict';

  const DEFAULT_SUPABASE_URL = 'https://ixbpqbjjjbkriutocvku.supabase.co';
  const DEFAULT_SUPABASE_ANON_KEY = 'sb_publishable_FFsJgsWzDS13QVv8OE4KQg_QNtfpliy';

  const currentOrigin =
    typeof window !== 'undefined' && window.location
      ? `${window.location.origin}${window.location.pathname}`
      : '';

  window.KKYConfig = Object.freeze({
    DEFAULT_SUPABASE_URL,
    DEFAULT_SUPABASE_ANON_KEY,
    TABLE_CONTRACTS: 'sozlesmeli_isler',
    TABLES: Object.freeze({
      contracts: 'sozlesmeli_isler',
      profiles: 'profiles',
      personnel: 'personnel',
      applications: 'applications',
      projects: 'projects',
      integrations: 'integrations',
      tasks: 'tasks',
      meetings: 'meetings',
      activityLogs: 'activity_logs'
    }),
    STORAGE_KEYS: Object.freeze({
      contracts: 'sozlesmeli_isler_data_v2',
      sbConfig: 'sozlesmeli_isler_supabase_config_v1'
    }),
    AUTH: Object.freeze({
      resetRedirectUrl: currentOrigin,
      passwordMinLength: 8
    }),
    STATUS_OPTIONS: Object.freeze(['Evet', 'Hayır', 'Beklemede']),
    PERSONNEL_MODULES: Object.freeze([
      'FKYS', 'İKYS', 'ABYS', 'AVYS', 'PYS', 'MSKYS', 'YBS', 'İYBS', 'Diğer'
    ]),
    ROLE_PERMISSIONS: Object.freeze({
      admin: Object.freeze({ canWrite: true, canDelete: true, canManageSettings: true }),
      editor: Object.freeze({ canWrite: true, canDelete: false, canManageSettings: false }),
      viewer: Object.freeze({ canWrite: false, canDelete: false, canManageSettings: false })
    }),
    VIEWS: Object.freeze([
      'dashboard',
      'personnel',
      'applications',
      'projects',
      'integrations',
      'tasks',
      'meetings',
      'contracts',
      'audit'
    ])
  });
})();
