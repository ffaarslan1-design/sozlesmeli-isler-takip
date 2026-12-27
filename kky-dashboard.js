
/* KKY Şube Yönetim Paneli
   Dashboard verileri Supabase'den okunur.
   Sözleşmeli İşler modülüne ve verilerine müdahale etmez.
*/
(function () {
  'use strict';

  const main = document.querySelector('main');
  const header = document.querySelector('header');

  if (!main || !header || typeof supabaseClient === 'undefined') {
    console.error('KKY Dashboard: Ana uygulama veya Supabase bağlantısı bulunamadı.');
    return;
  }

  main.id = 'contractsWorkspace';
  main.classList.add('hidden');

  const style = document.createElement('style');
  style.textContent = `
    :root { --kky-navy:#17345b; --kky-blue:#245b91; }
    body { background:#f4f6f9 !important; }
    #kkyNav { background:var(--kky-navy); color:#fff; }
    #kkyNav .kky-nav-btn {
      border:1px solid rgba(255,255,255,.16);
      color:#dbeafe;
    }
    #kkyNav .kky-nav-btn.active,
    #kkyNav .kky-nav-btn:hover {
      background:#fff;
      color:var(--kky-navy);
    }
    #kkyDashboard {
      max-width:1680px;
      margin:0 auto;
      width:100%;
      padding:24px 16px 40px;
    }
    .kky-card {
      background:#fff;
      border:1px solid #e2e8f0;
      border-radius:16px;
      padding:18px;
      box-shadow:0 1px 2px rgba(15,23,42,.04);
    }
    .kky-label {
      color:#64748b;
      font-size:11px;
      font-weight:700;
      letter-spacing:.06em;
      text-transform:uppercase;
    }
    .kky-value {
      color:#17345b;
      font-size:29px;
      line-height:1.2;
      font-weight:750;
      margin-top:10px;
    }
    .kky-muted {
      color:#64748b;
      font-size:12px;
      margin-top:7px;
    }
    .kky-section-title {
      color:#17345b;
      font-size:15px;
      font-weight:700;
    }
    .kky-table {
      width:100%;
      border-collapse:collapse;
      font-size:13px;
    }
    .kky-table th {
      text-align:left;
      color:#64748b;
      font-size:11px;
      text-transform:uppercase;
      background:#f8fafc;
      padding:11px 12px;
    }
    .kky-table td {
      border-top:1px solid #eef2f7;
      padding:12px;
      color:#334155;
    }
    .kky-pill {
      display:inline-flex;
      padding:4px 9px;
      border-radius:999px;
      background:#eff6ff;
      color:#1d4ed8;
      font-size:11px;
      font-weight:700;
      white-space:nowrap;
    }
    .kky-error {
      color:#b45309;
      background:#fffbeb;
      border:1px solid #fde68a;
      border-radius:10px;
      padding:10px 12px;
      font-size:12px;
    }
    .kky-refresh {
      background:#fff;
      border:1px solid #cbd5e1;
      color:#334155;
      border-radius:9px;
      padding:9px 13px;
      font-size:12px;
      font-weight:600;
    }
    .kky-refresh:hover { background:#f8fafc; }
    @media (min-width:768px) {
      #kkyDashboard { padding:28px 24px 44px; }
    }
  `;
  document.head.appendChild(style);

  const heading = header.querySelector('h1');
  if (heading) heading.textContent = 'KKY Şube Yönetim Paneli';

  const subtitle = header.querySelector('p');
  if (subtitle) {
    subtitle.textContent =
      'TCDD Taşımacılık A.Ş. · Bilgi Teknolojileri Dairesi Başkanlığı';
  }

  const logo = header.querySelector('.rounded-xl.bg-indigo-600');
  if (logo) {
    logo.classList.remove('bg-indigo-600');
    logo.classList.add('bg-slate-800');
    const icon = logo.querySelector('i');
    if (icon) icon.className = 'fa-solid fa-train text-lg';
  }

  // Üst menü
  const nav = document.createElement('nav');
  nav.id = 'kkyNav';
  nav.className = 'sticky top-[72px] z-20 shadow-sm';
  nav.innerHTML = `
    <div class="max-w-[1680px] mx-auto px-4 sm:px-6 lg:px-8 py-2.5 flex flex-wrap gap-2">
      <button class="kky-nav-btn active rounded-lg px-4 py-2 text-sm font-semibold"
        data-view="dashboard">
        <i class="fa-solid fa-chart-pie mr-2"></i>Genel Bakış
      </button>
      <button class="kky-nav-btn rounded-lg px-4 py-2 text-sm font-semibold"
        data-view="personnel">
        <i class="fa-solid fa-users mr-2"></i>Personel
      </button>
      <button class="kky-nav-btn rounded-lg px-4 py-2 text-sm font-semibold"
        data-view="contracts">
        <i class="fa-solid fa-file-contract mr-2"></i>Sözleşmeler
      </button>
      <span class="ml-auto self-center text-xs text-blue-100">
        Kurumsal Yönetim Paneli
      </span>
    </div>
  `;
  header.insertAdjacentElement('afterend', nav);

  // Dashboard ekranı
  const dashboard = document.createElement('section');
  dashboard.id = 'kkyDashboard';

  dashboard.innerHTML = `
    <div class="flex flex-col md:flex-row md:items-end md:justify-between gap-3 mb-6">
      <div>
        <div class="text-xs font-bold tracking-widest text-slate-500 uppercase">
          Bilgi Teknolojileri Dairesi Başkanlığı
        </div>
        <h2 class="text-2xl md:text-3xl font-bold text-slate-800 mt-1">
          Yönetici Dashboard
        </h2>
        <p class="text-sm text-slate-500 mt-1">
          KKY Şube Müdürlüğü faaliyetlerinin genel görünümü
        </p>
      </div>
      <div class="flex items-center gap-3">
        <span class="text-xs text-slate-500" id="kkyUpdatedAt">
          Veriler yükleniyor...
        </span>
        <button id="kkyRefresh" class="kky-refresh">
          <i class="fa-solid fa-rotate mr-1"></i> Yenile
        </button>
      </div>
    </div>

    <div id="kkyConnectionError" class="hidden kky-error mb-5"></div>

    <!-- Ana göstergeler -->
    <div class="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-4 mb-5">

      <div class="kky-card">
        <div class="flex justify-between items-start">
          <div>
            <div class="kky-label">Toplam Personel</div>
            <div class="kky-value" id="kkyPersonnel">—</div>
            <div class="kky-muted" id="kkyPersonnelSub">Aktif personel sayısı</div>
          </div>
          <div class="w-11 h-11 rounded-xl bg-blue-50 text-blue-700 flex items-center justify-center text-lg">
            <i class="fa-solid fa-users"></i>
          </div>
        </div>
      </div>

      <div class="kky-card">
        <div class="flex justify-between items-start">
          <div>
            <div class="kky-label">Uygulama ve Sistemler</div>
            <div class="kky-value" id="kkyApplications">—</div>
            <div class="kky-muted">KKY kapsamındaki kayıtlı sistemler</div>
          </div>
          <div class="w-11 h-11 rounded-xl bg-indigo-50 text-indigo-700 flex items-center justify-center text-lg">
            <i class="fa-solid fa-laptop-code"></i>
          </div>
        </div>
      </div>

      <div class="kky-card">
        <div class="flex justify-between items-start">
          <div>
            <div class="kky-label">Devam Eden Projeler</div>
            <div class="kky-value" id="kkyProjects">—</div>
            <div class="kky-muted" id="kkyProjectsSub">Proje durumu</div>
          </div>
          <div class="w-11 h-11 rounded-xl bg-cyan-50 text-cyan-700 flex items-center justify-center text-lg">
            <i class="fa-solid fa-diagram-project"></i>
          </div>
        </div>
      </div>

      <div class="kky-card">
        <div class="flex justify-between items-start">
          <div>
            <div class="kky-label">Aktif Entegrasyonlar</div>
            <div class="kky-value" id="kkyIntegrations">—</div>
            <div class="kky-muted" id="kkyIntegrationsSub">Entegrasyon durumu</div>
          </div>
          <div class="w-11 h-11 rounded-xl bg-emerald-50 text-emerald-700 flex items-center justify-center text-lg">
            <i class="fa-solid fa-arrows-left-right"></i>
          </div>
        </div>
      </div>

      <div class="kky-card">
        <div class="flex justify-between items-start">
          <div>
            <div class="kky-label">Açık Görevler</div>
            <div class="kky-value" id="kkyTasks">—</div>
            <div class="kky-muted" id="kkyTasksSub">Tamamlanmayı bekleyen görevler</div>
          </div>
          <div class="w-11 h-11 rounded-xl bg-amber-50 text-amber-700 flex items-center justify-center text-lg">
            <i class="fa-solid fa-list-check"></i>
          </div>
        </div>
      </div>

      <div class="kky-card">
        <div class="flex justify-between items-start">
          <div>
            <div class="kky-label">Yaklaşan Toplantılar</div>
            <div class="kky-value" id="kkyMeetings">—</div>
            <div class="kky-muted">Gelecek tarihli toplantılar</div>
          </div>
          <div class="w-11 h-11 rounded-xl bg-violet-50 text-violet-700 flex items-center justify-center text-lg">
            <i class="fa-solid fa-calendar-days"></i>
          </div>
        </div>
      </div>
            </div>

      <!-- Sözleşmeli İşler -->
   
    </div>
    <!-- Sözleşmeli İşler Özeti -->
    <div class="grid grid-cols-1 sm:grid-cols-2 gap-4 mb-5">

      <div class="kky-card cursor-pointer hover:shadow-md transition"
           id="kkyContractsCard">
        <div class="flex justify-between items-start">
          <div>
            <div class="kky-label">Toplam Sözleşmeli İş</div>
            <div class="kky-value" id="kkyContracts">—</div>
            <div class="kky-muted">Kayıtlı tüm sözleşmeli işler</div>
          </div>
          <div class="w-11 h-11 rounded-xl bg-rose-50 text-rose-700 flex items-center justify-center text-lg">
            <i class="fa-solid fa-file-contract"></i>
          </div>
        </div>
      </div>

      <div class="kky-card cursor-pointer hover:shadow-md transition"
           id="kkyCompletedContractsCard">
        <div class="flex justify-between items-start">
          <div>
            <div class="kky-label">Tamamlanan Sözleşmeli İş</div>
            <div class="kky-value" id="kkyCompletedContracts">—</div>
            <div class="kky-muted">Tamamlanmış sözleşmeli işler</div>
          </div>
          <div class="w-11 h-11 rounded-xl bg-green-50 text-green-700 flex items-center justify-center text-lg">
            <i class="fa-solid fa-circle-check"></i>
          </div>
        </div>
      </div>

    </div>
    <!-- Proje ve görev özetleri -->
    </div>

    <!-- Proje ve görev özetleri -->
    <div class="grid grid-cols-1 xl:grid-cols-2 gap-4 mb-5">

      <div class="kky-card">
        <div class="flex items-center justify-between mb-3">
          <h3 class="kky-section-title">Proje Durumları</h3>
          <span class="text-xs text-slate-500" id="kkyProjectTotal"></span>
        </div>
        <div class="grid grid-cols-3 gap-3" id="kkyProjectSummary">
          <div class="text-sm text-slate-400">Veriler yükleniyor...</div>
        </div>
        <div class="mt-4 border-t border-slate-100 pt-3">
          <h4 class="text-xs font-bold text-slate-600 mb-2">Son Eklenen Projeler</h4>
          <div id="kkyProjectList" class="space-y-3 text-sm">
            <span class="text-slate-400">Veriler yükleniyor...</span>
          </div>
        </div>
      </div>

      <div class="kky-card">
        <div class="flex items-center justify-between mb-3">
          <h3 class="kky-section-title">Görev Takibi</h3>
          <span class="text-xs text-slate-500" id="kkyTaskTotal"></span>
        </div>
        <div class="grid grid-cols-3 gap-3" id="kkyTaskSummary"></div>
        <div class="mt-4 border-t border-slate-100 pt-3">
          <h4 class="text-xs font-bold text-slate-600 mb-2">Son Görevler</h4>
          <div id="kkyTaskList" class="space-y-3 text-sm">
            <span class="text-slate-400">Veriler yükleniyor...</span>
          </div>
        </div>
      </div>
    </div>

    <!-- Toplantılar ve hareketler -->
    <div class="grid grid-cols-1 xl:grid-cols-2 gap-4">

      <div class="kky-card">
        <h3 class="kky-section-title mb-3">Yaklaşan Toplantılar</h3>
        <div class="overflow-x-auto">
          <table class="kky-table">
            <thead>
              <tr>
                <th>Toplantı</th>
                <th>Tarih</th>
                <th>Katılımcılar</th>
              </tr>
            </thead>
            <tbody id="kkyMeetingList"></tbody>
          </table>
        </div>
        <p id="kkyMeetingEmpty" class="hidden text-sm text-slate-400 text-center py-4">
          Yaklaşan toplantı bulunmuyor.
        </p>
      </div>

      <div class="kky-card">
        <h3 class="kky-section-title mb-3">Son Sistem Hareketleri</h3>
        <div id="kkyActivityList" class="space-y-3">
          <span class="text-sm text-slate-400">Veriler yükleniyor...</span>
        </div>
      </div>
    </div>
  `;

async function loadContractSummary() {
    const totalElement = document.getElementById('kkyContracts');
    const completedElement = document.getElementById('kkyCompletedContracts');

    if (!totalElement || !completedElement || !supabaseClient) return;

    const { count: total, error: totalError } = await supabaseClient
        .from('sozlesmeli_isler')
        .select('id', { count: 'exact', head: true });

    const { count: completed, error: completedError } = await supabaseClient
        .from('sozlesmeli_isler')
        .select('id', { count: 'exact', head: true })
        .eq('tamamlandi', true);

    if (totalError || completedError) {
        console.error('Sözleşmeli işler özeti alınamadı:', totalError || completedError);
        totalElement.textContent = '!';
        completedElement.textContent = '!';
        return;
    }

    totalElement.textContent = total ?? 0;
    completedElement.textContent = completed ?? 0;
}

loadContractSummary();

  main.insertAdjacentElement('beforebegin', dashboard);
     // Personel Yönetimi ekranı
  const personnelView = document.createElement('section');
  personnelView.id = 'kkyPersonnelView';
  personnelView.className = 'hidden';
  personnelView.style.cssText =
    'max-width:1680px;margin:0 auto;width:100%;padding:24px 16px 40px;';

  personnelView.innerHTML = `
    <div class="flex flex-col md:flex-row md:items-end md:justify-between gap-3 mb-6">
      <div>
        <div class="text-xs font-bold tracking-widest text-slate-500 uppercase">
          KKY Şube Müdürlüğü
        </div>
        <h2 class="text-2xl md:text-3xl font-bold text-slate-800 mt-1">
          Personel Yönetimi
        </h2>
        <p class="text-sm text-slate-500 mt-1">
          Personel kayıtları, modül sorumlulukları ve iletişim bilgileri
        </p>
      </div>
      <button id="kkyAddPersonnel"
        class="bg-blue-700 hover:bg-blue-800 text-white rounded-lg px-4 py-2.5 text-sm font-semibold">
        <i class="fa-solid fa-plus mr-2"></i>Personel Ekle
      </button>
    </div>

    <div class="grid grid-cols-1 sm:grid-cols-3 gap-4 mb-5">
      <div class="kky-card">
        <div class="kky-label">Toplam Personel</div>
        <div class="kky-value" id="personnelTotal">—</div>
      </div>
      <div class="kky-card">
        <div class="kky-label">Aktif Personel</div>
        <div class="kky-value text-emerald-700" id="personnelActive">—</div>
      </div>
      <div class="kky-card">
        <div class="kky-label">Pasif Personel</div>
        <div class="kky-value text-slate-500" id="personnelPassive">—</div>
      </div>
    </div>

    <div class="kky-card mb-5">
      <div class="grid grid-cols-1 md:grid-cols-2 gap-3">
        <input id="personnelSearch" type="text"
          placeholder="Personel adı veya unvan ara..."
          class="w-full border border-slate-200 rounded-lg px-3 py-2.5 text-sm outline-none focus:border-blue-500">

        <select id="personnelModuleFilter"
          class="w-full border border-slate-200 rounded-lg px-3 py-2.5 text-sm outline-none focus:border-blue-500">
          <option value="">Tüm Modüller</option>
          <option>FKYS</option>
          <option>İKYS</option>
          <option>ABYS</option>
          <option>AVYS</option>
          <option>PYS</option>
          <option>MSKYS</option>
          <option>YBS</option>
          <option>İYBS</option>
          <option>Diğer</option>
        </select>
      </div>
    </div>

    <div class="kky-card">
      <div class="flex items-center justify-between mb-4">
        <h3 class="kky-section-title">Personel Listesi</h3>
        <span class="text-xs text-slate-500" id="personnelListCount"></span>
      </div>

      <div class="overflow-x-auto">
        <table class="kky-table">
          <thead>
            <tr>
              <th>Ad Soyad</th>
              <th>Unvan</th>
              <th>Modül</th>
              <th>E-posta</th>
              <th>Durum</th>
              <th>İşlemler</th>
            </tr>
          </thead>
          <tbody id="personnelTableBody">
            <tr><td colspan="6" class="text-center text-slate-400">Yükleniyor...</td></tr>
          </tbody>
        </table>
      </div>
    </div>
  `;

  dashboard.insertAdjacentElement('afterend', personnelView);

  // Personel modalı
  const personnelModal = document.createElement('div');
  personnelModal.id = 'personnelModal';
  personnelModal.className =
    'hidden fixed inset-0 z-50 bg-slate-900/50 items-center justify-center p-4';

  personnelModal.innerHTML = `
    <div class="bg-white rounded-2xl shadow-xl w-full max-w-xl max-h-[90vh] overflow-y-auto">
      <div class="flex justify-between items-center p-5 border-b">
        <h3 id="personnelModalTitle" class="text-lg font-bold text-slate-800">
          Personel Ekle
        </h3>
        <button type="button" id="personnelModalClose"
          class="text-slate-400 hover:text-slate-700 text-xl">
          <i class="fa-solid fa-xmark"></i>
        </button>
      </div>

      <form id="personnelForm" class="p-5 space-y-4">
        <input type="hidden" id="personnelId">

        <div>
          <label class="block text-sm font-semibold text-slate-600 mb-1">Ad Soyad *</label>
          <input id="personnelName" required
            class="w-full border rounded-lg px-3 py-2.5 text-sm">
        </div>

        <div>
          <label class="block text-sm font-semibold text-slate-600 mb-1">Unvan</label>
          <input id="personnelTitle"
            class="w-full border rounded-lg px-3 py-2.5 text-sm">
        </div>

        <div>
          <label class="block text-sm font-semibold text-slate-600 mb-1">Modül</label>
          <select id="personnelModule"
            class="w-full border rounded-lg px-3 py-2.5 text-sm">
            <option value="">Modül seçiniz</option>
            <option>FKYS</option>
            <option>İKYS</option>
            <option>ABYS</option>
            <option>AVYS</option>
            <option>PYS</option>
            <option>MSKYS</option>
            <option>YBS</option>
            <option>İYBS</option>
            <option>Diğer</option>
          </select>
        </div>

        <div>
          <label class="block text-sm font-semibold text-slate-600 mb-1">E-posta</label>
          <input id="personnelEmail" type="email"
            class="w-full border rounded-lg px-3 py-2.5 text-sm">
        </div>

        <div>
          <label class="block text-sm font-semibold text-slate-600 mb-1">Telefon</label>
          <input id="personnelPhone"
            class="w-full border rounded-lg px-3 py-2.5 text-sm">
        </div>

        <label class="flex items-center gap-2 text-sm text-slate-700">
          <input id="personnelIsActive" type="checkbox" checked>
          Aktif personel
        </label>

        <div id="personnelFormError"
          class="hidden text-sm text-red-700 bg-red-50 rounded-lg p-3"></div>

        <div class="flex justify-end gap-2 pt-3">
          <button type="button" id="personnelCancel"
            class="border rounded-lg px-4 py-2 text-sm">Vazgeç</button>
          <button type="submit" id="personnelSave"
            class="bg-blue-700 hover:bg-blue-800 text-white rounded-lg px-5 py-2 text-sm font-semibold">
            Kaydet
          </button>
        </div>
      </form>
    </div>
  `;

  document.body.appendChild(personnelModal);

  // Personel detay modalı
  const personnelDetailModal = document.createElement('div');
  personnelDetailModal.id = 'personnelDetailModal';
  personnelDetailModal.className =
    'hidden fixed inset-0 z-50 bg-slate-900/50 items-center justify-center p-4';

  personnelDetailModal.innerHTML = `
    <div class="bg-white rounded-2xl shadow-xl w-full max-w-lg">
      <div class="flex justify-between items-center p-5 border-b">
        <h3 class="text-lg font-bold text-slate-800">Personel Detayı</h3>
        <button type="button" id="personnelDetailClose"
          class="text-slate-400 hover:text-slate-700 text-xl">
          <i class="fa-solid fa-xmark"></i>
        </button>
      </div>
      <div id="personnelDetailContent" class="p-5"></div>
    </div>
  `;

  document.body.appendChild(personnelDetailModal);

  // Yardımcı fonksiyonlar
  function safeText(value) {
    const div = document.createElement('div');
    div.textContent = value == null ? '' : String(value);
    return div.innerHTML;
  }

  function dateLabel(value, withTime = false) {
    if (!value) return '—';

    const date = new Date(value);
    if (Number.isNaN(date.getTime())) return '—';

    return date.toLocaleString('tr-TR', withTime
      ? { dateStyle: 'short', timeStyle: 'short' }
      : { dateStyle: 'short' });
  }

  function normalized(value) {
    return String(value || '').trim().toLocaleLowerCase('tr-TR');
  }

  function isCompleted(status) {
    const s = normalized(status);
    return s.includes('tamam') || s.includes('bitti') ||
      s.includes('sonuçlandı') || s.includes('sonuclandi');
  }

  function isPending(status) {
    const s = normalized(status);
    return s.includes('bekle') || s.includes('plan') ||
      s.includes('başlanmadı') || s.includes('baslanmadi');
  }

  function statusBox(label, value) {
    return `
      <div class="rounded-xl bg-slate-50 border border-slate-100 p-3">
        <div class="text-xs text-slate-500">${label}</div>
        <div class="text-2xl font-bold text-slate-800 mt-1">${value}</div>
      </div>
    `;
  }

  function showReadError(tableName, error) {
    console.error(`${tableName} tablosu okunamadı:`, error);
    return { data: null, error };
  }

  async function readTable(tableName, columns, orderColumn, ascending) {
    try {
      let query = supabaseClient.from(tableName).select(columns);

      if (orderColumn) {
        query = query.order(orderColumn, { ascending: ascending === true });
      }

      const result = await query;
      if (result.error) return showReadError(tableName, result.error);

      return { data: result.data || [], error: null };
    } catch (error) {
      return showReadError(tableName, error);
    }
  }

  function setMetric(id, result, value, subtitleId, subtitle) {
    const element = document.getElementById(id);
    if (element) element.textContent = result.error ? '—' : value;

    if (subtitleId) {
      const sub = document.getElementById(subtitleId);
      if (sub) sub.textContent = result.error
        ? 'Veri alınamadı'
        : subtitle;
    }
  }

  // Dashboard verilerini yükle
  async function loadDashboard() {
    const refreshButton = document.getElementById('kkyRefresh');
    refreshButton.disabled = true;
    refreshButton.innerHTML =
      '<i class="fa-solid fa-spinner fa-spin mr-1"></i> Yükleniyor';

    document.getElementById('kkyConnectionError').classList.add('hidden');

    if (!supabaseClient) {
      document.getElementById('kkyConnectionError').textContent =
        'Supabase bağlantısı bulunamadı. Dashboard verileri yüklenemiyor.';
      document.getElementById('kkyConnectionError').classList.remove('hidden');
      refreshButton.disabled = false;
      refreshButton.innerHTML =
        '<i class="fa-solid fa-rotate mr-1"></i> Yenile';
      return;
    }

    const results = await Promise.all([
      readTable('personnel',
        'id,full_name,title,module,email,phone,is_active,created_at',
        'full_name', true),

      readTable('applications',
        'id,name,category,status,technology,created_at',
        'name', true),

      readTable('projects',
        'id,name,description,responsible,status,progress,start_date,end_date,created_at',
        'created_at', false),

      readTable('integrations',
        'id,name,source_system,target_system,institution,status,created_at',
        'name', true),

      readTable('tasks',
        'id,title,description,responsible,priority,status,due_date,completed_at,created_at',
        'created_at', false),

      readTable('meetings',
        'id,title,meeting_date,participants,agenda,decisions,created_at',
        'meeting_date', true),

      readTable('activity_logs',
        'id,action,module,description,created_at',
        'created_at', false)
    ]);

    const [
      personnelResult,
      applicationsResult,
      projectsResult,
      integrationsResult,
      tasksResult,
      meetingsResult,
      activityResult
    ] = results;

    const personnel = personnelResult.data || [];
    const applications = applicationsResult.data || [];
    const projects = projectsResult.data || [];
    const integrations = integrationsResult.data || [];
    const tasks = tasksResult.data || [];
    const meetings = meetingsResult.data || [];
    const activities = activityResult.data || [];

    // Personel
    const activePersonnel = personnel.filter(p => p.is_active === true).length;

    setMetric(
      'kkyPersonnel',
      personnelResult,
      personnel.length,
      'kkyPersonnelSub',
      `${activePersonnel} aktif personel`
    );

    // Uygulama ve sistemler
    setMetric(
      'kkyApplications',
      applicationsResult,
      applications.length
    );

    // Projeler
    const completedProjects = projects.filter(p => isCompleted(p.status)).length;
    const pendingProjects = projects.filter(p => isPending(p.status)).length;
    const ongoingProjects = projects.length - completedProjects - pendingProjects;

    setMetric(
      'kkyProjects',
      projectsResult,
      ongoingProjects,
      'kkyProjectsSub',
      `${pendingProjects} bekleyen · ${completedProjects} tamamlanan`
    );

    document.getElementById('kkyProjectTotal').textContent =
      projectsResult.error ? '' : `${projects.length} toplam proje`;

    document.getElementById('kkyProjectSummary').innerHTML =
      projectsResult.error ? '<div class="text-sm text-amber-700">Proje verileri alınamadı.</div>' : [
        statusBox('Devam Eden', ongoingProjects),
        statusBox('Bekleyen', pendingProjects),
        statusBox('Tamamlanan', completedProjects)
      ].join('');

    const recentProjects = projects.slice(0, 5);

    document.getElementById('kkyProjectList').innerHTML =
      projectsResult.error ? '' :
      recentProjects.length
        ? recentProjects.map(p => `
            <div class="flex items-center justify-between gap-3 border-b border-slate-100 pb-2">
              <div class="min-w-0">
                <div class="font-semibold text-slate-700 truncate">${safeText(p.name)}</div>
                <div class="text-xs text-slate-400">${safeText(p.responsible || 'Sorumlu belirtilmemiş')}</div>
              </div>
              <span class="kky-pill">${safeText(p.status || 'Durum yok')}</span>
            </div>
          `).join('')
        : '<span class="text-slate-400">Henüz proje kaydı bulunmuyor.</span>';

    // Entegrasyonlar
    const activeIntegrations = integrations.filter(i => {
      const s = normalized(i.status);
      return s.includes('aktif') || s.includes('çalış') || s.includes('calis');
    }).length;

    const pendingIntegrations = integrations.filter(i => isPending(i.status)).length;

    setMetric(
      'kkyIntegrations',
      integrationsResult,
      activeIntegrations,
      'kkyIntegrationsSub',
      `${pendingIntegrations} bekleyen · ${integrations.length} toplam entegrasyon`
    );

    // Görevler
    const completedTasks = tasks.filter(t => isCompleted(t.status)).length;
    const pendingTasks = tasks.filter(t => isPending(t.status)).length;
    const openTasks = tasks.length - completedTasks;

    setMetric(
      'kkyTasks',
      tasksResult,
      openTasks,
      'kkyTasksSub',
      `${pendingTasks} bekleyen · ${completedTasks} tamamlanan`
    );

    document.getElementById('kkyTaskTotal').textContent =
      tasksResult.error ? '' : `${tasks.length} toplam görev`;

    document.getElementById('kkyTaskSummary').innerHTML =
      tasksResult.error ? '<div class="text-sm text-amber-700">Görev verileri alınamadı.</div>' : [
        statusBox('Açık', openTasks),
        statusBox('Bekleyen', pendingTasks),
        statusBox('Tamamlanan', completedTasks)
      ].join('');

    const recentTasks = tasks.slice(0, 5);

    document.getElementById('kkyTaskList').innerHTML =
      tasksResult.error ? '' :
      recentTasks.length
        ? recentTasks.map(t => `
            <div class="flex items-center justify-between gap-3 border-b border-slate-100 pb-2">
              <div class="min-w-0">
                <div class="font-semibold text-slate-700 truncate">${safeText(t.title)}</div>
                <div class="text-xs text-slate-400">
                  ${safeText(t.responsible || 'Sorumlu belirtilmemiş')}
                  ${t.due_date ? ' · Termin: ' + dateLabel(t.due_date) : ''}
                </div>
              </div>
              <span class="kky-pill">${safeText(t.status || 'Durum yok')}</span>
            </div>
          `).join('')
        : '<span class="text-slate-400">Henüz görev kaydı bulunmuyor.</span>';

    // Yaklaşan toplantılar
    const now = new Date();
    const upcomingMeetings = meetings
      .filter(m => m.meeting_date && new Date(m.meeting_date) >= now)
      .sort((a, b) => new Date(a.meeting_date) - new Date(b.meeting_date))
      .slice(0, 5);

    setMetric(
      'kkyMeetings',
      meetingsResult,
      upcomingMeetings.length
    );

    document.getElementById('kkyMeetingList').innerHTML =
      meetingsResult.error ? '' :
      upcomingMeetings.map(m => `
        <tr>
          <td class="font-semibold">${safeText(m.title)}</td>
          <td>${dateLabel(m.meeting_date, true)}</td>
          <td>${safeText(m.participants || '—')}</td>
        </tr>
      `).join('');

    document.getElementById('kkyMeetingEmpty').classList.toggle(
      'hidden',
      meetingsResult.error || upcomingMeetings.length > 0
    );

    // Son sistem hareketleri
    const recentActivities = activities.slice(0, 7);

    document.getElementById('kkyActivityList').innerHTML =
      activityResult.error ? '<span class="text-sm text-amber-700">Hareket kayıtları alınamadı.</span>' :
      recentActivities.length
        ? recentActivities.map(a => `
            <div class="flex gap-3 border-b border-slate-100 pb-3">
              <div class="w-8 h-8 shrink-0 rounded-lg bg-slate-100 text-slate-600 flex items-center justify-center">
                <i class="fa-solid fa-clock-rotate-left text-xs"></i>
              </div>
              <div class="min-w-0">
                <div class="text-sm font-semibold text-slate-700">
                  ${safeText(a.action || 'İşlem')}
                  ${a.module ? ' · ' + safeText(a.module) : ''}
                </div>
                <div class="text-xs text-slate-500 mt-1">
                  ${safeText(a.description || '')}
                </div>
                <div class="text-xs text-slate-400 mt-1">
                  ${dateLabel(a.created_at, true)}
                </div>
              </div>
            </div>
          `).join('')
        : '<span class="text-sm text-slate-400">Henüz sistem hareketi kaydedilmemiş.</span>';

    // Okuma hatası olan tabloları bildir
    const failedTables = results
      .map((r, index) => r.error
        ? ['Personel', 'Uygulamalar', 'Projeler', 'Entegrasyonlar',
           'Görevler', 'Toplantılar', 'Sistem hareketleri'][index]
        : null)
      .filter(Boolean);

    if (failedTables.length) {
      const errorBox = document.getElementById('kkyConnectionError');
      errorBox.textContent =
        `Bazı veriler okunamadı: ${failedTables.join(', ')}. Supabase tablo izinlerini (RLS) kontrol etmeliyiz.`;
      errorBox.classList.remove('hidden');
    }

    document.getElementById('kkyUpdatedAt').textContent =
      'Son güncelleme: ' + new Date().toLocaleString('tr-TR');

    refreshButton.disabled = false;
    refreshButton.innerHTML =
      '<i class="fa-solid fa-rotate mr-1"></i> Yenile';
  }
  // Personel Yönetimi işlemleri
  let personnelCache = [];

  const personnelModules = [
    'FKYS', 'İKYS', 'ABYS', 'AVYS',
    'PYS', 'MSKYS', 'YBS', 'İYBS', 'Diğer'
  ];

  function renderPersonnel() {
    const search = normalized(
      document.getElementById('personnelSearch').value
    );
    const moduleFilter =
      document.getElementById('personnelModuleFilter').value;

    const filtered = personnelCache.filter(p => {
      const matchesSearch =
        normalized(p.full_name).includes(search) ||
        normalized(p.title).includes(search);

      const matchesModule =
        !moduleFilter || p.module === moduleFilter;

      return matchesSearch && matchesModule;
    });

    document.getElementById('personnelTotal').textContent =
      personnelCache.length;

    document.getElementById('personnelActive').textContent =
      personnelCache.filter(p => p.is_active === true).length;

    document.getElementById('personnelPassive').textContent =
      personnelCache.filter(p => p.is_active !== true).length;

    document.getElementById('personnelListCount').textContent =
      `${filtered.length} kayıt gösteriliyor`;

    const tbody = document.getElementById('personnelTableBody');

    if (!filtered.length) {
      tbody.innerHTML = `
        <tr>
          <td colspan="6" class="text-center text-slate-400 py-8">
            Personel kaydı bulunamadı.
          </td>
        </tr>`;
      return;
    }

    tbody.innerHTML = filtered.map(p => `
      <tr>
        <td>
          <button type="button"
            class="personnel-detail-btn font-semibold text-blue-800 hover:underline text-left"
            data-id="${safeText(p.id)}">
            ${safeText(p.full_name)}
          </button>
        </td>
        <td>${safeText(p.title || '—')}</td>
        <td><span class="kky-pill">${safeText(p.module || 'Belirtilmemiş')}</span></td>
        <td>${safeText(p.email || '—')}</td>
        <td>
          <span class="kky-pill ${p.is_active === true
            ? 'bg-emerald-50 text-emerald-700'
            : 'bg-slate-100 text-slate-500'}">
            ${p.is_active === true ? 'Aktif' : 'Pasif'}
          </span>
        </td>
        <td>
          <div class="flex items-center gap-2">
            <button type="button"
              class="personnel-edit-btn text-blue-700 hover:text-blue-900"
              data-id="${safeText(p.id)}" title="Düzenle">
              <i class="fa-solid fa-pen"></i>
            </button>
            <button type="button"
              class="personnel-delete-btn text-red-600 hover:text-red-800"
              data-id="${safeText(p.id)}" title="Sil">
              <i class="fa-solid fa-trash"></i>
            </button>
          </div>
        </td>
      </tr>
    `).join('');
  }

  async function loadPersonnel() {
    const result = await readTable(
      'personnel',
      'id,full_name,title,module,email,phone,is_active,created_at',
      'full_name',
      true
    );

    if (result.error) {
      document.getElementById('personnelTableBody').innerHTML = `
        <tr><td colspan="6" class="text-center text-amber-700 py-6">
          Personel verileri alınamadı. Supabase tablo izinlerini kontrol etmeliyiz.
        </td></tr>`;
      return;
    }

    personnelCache = result.data || [];
    renderPersonnel();
  }

  function closePersonnelModal() {
    personnelModal.classList.add('hidden');
    personnelModal.classList.remove('flex');
  }

  function openPersonnelModal(person = null) {
    document.getElementById('personnelForm').reset();
    document.getElementById('personnelId').value = person?.id || '';
    document.getElementById('personnelName').value = person?.full_name || '';
    document.getElementById('personnelTitle').value = person?.title || '';
    document.getElementById('personnelModule').value = person?.module || '';
    document.getElementById('personnelEmail').value = person?.email || '';
    document.getElementById('personnelPhone').value = person?.phone || '';
    document.getElementById('personnelIsActive').checked =
      person ? person.is_active === true : true;

    document.getElementById('personnelModalTitle').textContent =
      person ? 'Personel Bilgilerini Düzenle' : 'Yeni Personel Ekle';

    document.getElementById('personnelFormError').classList.add('hidden');

    personnelModal.classList.remove('hidden');
    personnelModal.classList.add('flex');
  }

  function closePersonnelDetail() {
    personnelDetailModal.classList.add('hidden');
    personnelDetailModal.classList.remove('flex');
  }

  function openPersonnelDetail(person) {
    document.getElementById('personnelDetailContent').innerHTML = `
      <div class="flex items-center gap-4 mb-5">
        <div class="w-14 h-14 rounded-2xl bg-blue-50 text-blue-700 flex items-center justify-center text-2xl">
          <i class="fa-solid fa-user"></i>
        </div>
        <div>
          <h4 class="text-xl font-bold text-slate-800">${safeText(person.full_name)}</h4>
          <p class="text-sm text-slate-500">${safeText(person.title || 'Unvan belirtilmemiş')}</p>
        </div>
      </div>

      <div class="space-y-3">
        <div class="flex justify-between border-b pb-2 gap-3">
          <span class="text-sm text-slate-500">Modül</span>
          <strong class="text-sm text-slate-800">${safeText(person.module || 'Belirtilmemiş')}</strong>
        </div>
        <div class="flex justify-between border-b pb-2 gap-3">
          <span class="text-sm text-slate-500">E-posta</span>
          <span class="text-sm text-slate-800 break-all">${safeText(person.email || '—')}</span>
        </div>
        <div class="flex justify-between border-b pb-2 gap-3">
          <span class="text-sm text-slate-500">Telefon</span>
          <span class="text-sm text-slate-800">${safeText(person.phone || '—')}</span>
        </div>
        <div class="flex justify-between gap-3">
          <span class="text-sm text-slate-500">Durum</span>
          <span class="kky-pill ${person.is_active === true
            ? 'bg-emerald-50 text-emerald-700'
            : 'bg-slate-100 text-slate-500'}">
            ${person.is_active === true ? 'Aktif' : 'Pasif'}
          </span>
        </div>
      </div>

      <div class="flex justify-end mt-6">
        <button type="button" id="personnelDetailEdit"
          class="bg-blue-700 hover:bg-blue-800 text-white rounded-lg px-4 py-2 text-sm font-semibold">
          <i class="fa-solid fa-pen mr-2"></i>Düzenle
        </button>
      </div>
    `;

    personnelDetailModal.classList.remove('hidden');
    personnelDetailModal.classList.add('flex');

    document.getElementById('personnelDetailEdit').onclick = () => {
      closePersonnelDetail();
      openPersonnelModal(person);
    };
  }

  document.getElementById('kkyAddPersonnel').addEventListener('click', () => {
    openPersonnelModal();
  });

  document.getElementById('personnelModalClose')
    .addEventListener('click', closePersonnelModal);

  document.getElementById('personnelCancel')
    .addEventListener('click', closePersonnelModal);

  document.getElementById('personnelDetailClose')
    .addEventListener('click', closePersonnelDetail);

  document.getElementById('personnelSearch')
    .addEventListener('input', renderPersonnel);

  document.getElementById('personnelModuleFilter')
    .addEventListener('change', renderPersonnel);

  document.getElementById('personnelForm')
    .addEventListener('submit', async event => {
      event.preventDefault();

      const saveButton = document.getElementById('personnelSave');
      const errorBox = document.getElementById('personnelFormError');

      const id = document.getElementById('personnelId').value;

      const record = {
        full_name: document.getElementById('personnelName').value.trim(),
        title: document.getElementById('personnelTitle').value.trim() || null,
        module: document.getElementById('personnelModule').value || null,
        email: document.getElementById('personnelEmail').value.trim() || null,
        phone: document.getElementById('personnelPhone').value.trim() || null,
        is_active: document.getElementById('personnelIsActive').checked
      };

      if (!record.full_name) return;

      saveButton.disabled = true;
      saveButton.textContent = 'Kaydediliyor...';
      errorBox.classList.add('hidden');

      try {
        const result = id
          ? await supabaseClient.from('personnel').update(record).eq('id', id)
          : await supabaseClient.from('personnel').insert([record]);

        if (result.error) throw result.error;

        closePersonnelModal();
        await loadPersonnel();
        await loadDashboard();

      } catch (error) {
        console.error('Personel kaydedilemedi:', error);
        errorBox.textContent =
          error.message || 'Kayıt sırasında bir hata oluştu.';
        errorBox.classList.remove('hidden');
      } finally {
        saveButton.disabled = false;
        saveButton.textContent = 'Kaydet';
      }
    });

  document.getElementById('personnelTableBody')
    .addEventListener('click', async event => {
      const detailButton = event.target.closest('.personnel-detail-btn');
      const editButton = event.target.closest('.personnel-edit-btn');
      const deleteButton = event.target.closest('.personnel-delete-btn');

      if (detailButton) {
        const person = personnelCache.find(p => p.id === detailButton.dataset.id);
        if (person) openPersonnelDetail(person);
      }

      if (editButton) {
        const person = personnelCache.find(p => p.id === editButton.dataset.id);
        if (person) openPersonnelModal(person);
      }

      if (deleteButton) {
        const person = personnelCache.find(p => p.id === deleteButton.dataset.id);
        if (!person) return;

        if (!confirm(`${person.full_name} isimli personel kaydını silmek istediğinize emin misiniz?`)) {
          return;
        }

        const result = await supabaseClient
          .from('personnel')
          .delete()
          .eq('id', person.id);

        if (result.error) {
          alert('Personel silinemedi: ' + result.error.message);
          return;
        }

        await loadPersonnel();
        await loadDashboard();
      }
    });
  // Ekran geçişleri
  function showView(view) {
  const isContracts = view === 'contracts';
  const isPersonnel = view === 'personnel';

  dashboard.classList.toggle('hidden', isContracts || isPersonnel);
  personnelView.classList.toggle('hidden', !isPersonnel);
  main.classList.toggle('hidden', !isContracts);

  nav.querySelectorAll('[data-view]').forEach(btn => {
    btn.classList.toggle('active', btn.dataset.view === view);
  });

  if (isPersonnel) {
    loadPersonnel();
  }

  window.scrollTo({ top: 0, behavior: 'smooth' });
}

  nav.addEventListener('click', event => {
    const btn = event.target.closest('[data-view]');
    if (!btn) return;
    showView(btn.dataset.view);
  });

  document.getElementById('kkyRefresh')
    .addEventListener('click', loadDashboard);

  const addButton = document.getElementById('btnAddNew');
  if (addButton) {
    addButton.addEventListener('click', () => showView('contracts'));
  }

  // Sözleşme modülündeki yenileme sonrasında Dashboard'u da güncelle.
  const originalRenderTable = renderTable;
  renderTable = function () {
    originalRenderTable();
    if (!dashboard.classList.contains('hidden')) {
      loadDashboard();
    }
  };

  showView('dashboard');
  loadDashboard();

})();
