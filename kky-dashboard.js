
/* KKY Şube Yönetici Paneli - Dashboard
   Mevcut sözleşme verilerini değiştirmez veya silmez.
*/
(function () {
  'use strict';

  const main = document.querySelector('main');
  const header = document.querySelector('header');

  if (!main || !header || typeof contracts === 'undefined' ||
      typeof renderTable !== 'function') {
    console.error('KKY Dashboard: Mevcut sözleşme uygulaması bulunamadı.');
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
      letter-spacing:.07em;
      text-transform:uppercase;
    }
    .kky-value {
      color:#17345b;
      font-size:27px;
      line-height:1.2;
      font-weight:750;
      margin-top:9px;
    }
    .kky-muted {
      color:#64748b;
      font-size:12px;
      margin-top:6px;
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
    }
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

  const nav = document.createElement('nav');
  nav.id = 'kkyNav';
  nav.className = 'sticky top-[72px] z-20 shadow-sm';

  nav.innerHTML = `
    <div class="max-w-[1680px] mx-auto px-4 sm:px-6 lg:px-8 py-2.5 flex flex-wrap gap-2">
      <button class="kky-nav-btn active rounded-lg px-4 py-2 text-sm font-semibold" data-view="dashboard">
        <i class="fa-solid fa-chart-pie mr-2"></i>Genel Bakış
      </button>
      <button class="kky-nav-btn rounded-lg px-4 py-2 text-sm font-semibold" data-view="contracts">
        <i class="fa-solid fa-file-contract mr-2"></i>Sözleşmeler
      </button>
      <button class="kky-nav-btn rounded-lg px-4 py-2 text-sm font-semibold" data-view="projects" disabled>
        <i class="fa-solid fa-diagram-project mr-2"></i>Projeler
      </button>
      <button class="kky-nav-btn rounded-lg px-4 py-2 text-sm font-semibold" data-view="tasks" disabled>
        <i class="fa-solid fa-list-check mr-2"></i>Görevler
      </button>
      <button class="kky-nav-btn rounded-lg px-4 py-2 text-sm font-semibold" data-view="people" disabled>
        <i class="fa-solid fa-users mr-2"></i>Personel
      </button>
      <button class="kky-nav-btn rounded-lg px-4 py-2 text-sm font-semibold" data-view="meetings" disabled>
        <i class="fa-solid fa-calendar-days mr-2"></i>Toplantılar
      </button>
      <span class="ml-auto self-center text-xs text-blue-100">Kurumsal Yönetim Paneli</span>
    </div>
  `;

  header.insertAdjacentElement('afterend', nav);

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
          Şube faaliyetlerinin güncel özeti
        </p>
      </div>
      <div class="text-xs text-slate-500" id="kkyUpdatedAt">
        Veriler yükleniyor…
      </div>
    </div>

    <div class="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4 mb-5">
      <div class="kky-card">
        <div class="kky-label">Aktif Sözleşme</div>
        <div class="kky-value" id="kkyActive">—</div>
        <div class="kky-muted">Tamamlanmamış sözleşmeli işler</div>
      </div>
      <div class="kky-card">
        <div class="kky-label">Tamamlanan İş</div>
        <div class="kky-value" id="kkyCompleted">—</div>
        <div class="kky-muted">Tamamlandı olarak işaretlenenler</div>
      </div>
      <div class="kky-card">
        <div class="kky-label">Toplam Sözleşme Tutarı</div>
        <div class="kky-value text-xl" id="kkyContractTotal">—</div>
        <div class="kky-muted">Kayıtlı sözleşmelerin toplam bedeli</div>
      </div>
      <div class="kky-card">
        <div class="kky-label">Ödenen Hakediş</div>
        <div class="kky-value text-xl" id="kkyPaidTotal">—</div>
        <div class="kky-muted">Kayıtlı hakedişlerin toplamı</div>
      </div>
    </div>

    <div class="grid grid-cols-1 xl:grid-cols-3 gap-4 mb-5">
      <div class="kky-card xl:col-span-2">
        <h3 class="kky-section-title mb-3">Sözleşme Durumu</h3>
        <div class="grid grid-cols-1 sm:grid-cols-3 gap-3" id="kkyStatusSummary"></div>
        <div class="text-xs text-slate-500 mt-3" id="kkyContractCount"></div>
      </div>
      <div class="kky-card">
        <h3 class="kky-section-title mb-3">Takip Gerektiren İşlemler</h3>
        <div class="space-y-3" id="kkyPendingSummary"></div>
      </div>
    </div>

    <div class="kky-card mb-5">
      <div class="flex items-center justify-between gap-3 mb-3">
        <h3 class="kky-section-title">Yaklaşan Sözleşme Bitişleri</h3>
        <button id="kkyGoContracts" class="text-sm font-semibold text-blue-800 hover:underline">
          Tüm sözleşmeler
        </button>
      </div>
      <div class="overflow-x-auto">
        <table class="kky-table">
          <thead>
            <tr>
              <th>İşin Adı</th>
              <th>Yüklenici</th>
              <th>Bitiş Tarihi</th>
              <th>Kalan Süre</th>
            </tr>
          </thead>
          <tbody id="kkyDeadlineRows"></tbody>
        </table>
      </div>
      <p id="kkyNoDeadlines" class="hidden text-sm text-slate-500 py-5 text-center">
        Yaklaşan bitiş tarihli aktif sözleşme bulunmuyor.
      </p>
    </div>

    <div class="grid grid-cols-1 md:grid-cols-3 gap-4">
      <div class="kky-card">
        <h3 class="font-bold text-slate-700">Proje Yönetimi</h3>
        <p class="kky-muted">Proje modülü sonraki aşamada eklenecek.</p>
      </div>
      <div class="kky-card">
        <h3 class="font-bold text-slate-700">Görev Yönetimi</h3>
        <p class="kky-muted">Görev, sorumlu ve termin takibi sonraki aşamada eklenecek.</p>
      </div>
      <div class="kky-card">
        <h3 class="font-bold text-slate-700">Toplantı Yönetimi</h3>
        <p class="kky-muted">Toplantı gündemi ve karar takibi sonraki aşamada eklenecek.</p>
      </div>
    </div>
  `;

  main.insertAdjacentElement('beforebegin', dashboard);

  function money(n) {
    return new Intl.NumberFormat('tr-TR', {
      style: 'currency',
      currency: 'TRY',
      maximumFractionDigits: 0
    }).format(Number(n) || 0);
  }

  function dateLabel(value) {
    if (!value) return '—';
    const d = new Date(value + 'T00:00:00');
    return Number.isNaN(d.getTime()) ? '—' : d.toLocaleDateString('tr-TR');
  }

  function renderDashboard() {
    const list = Array.isArray(contracts) ? contracts : [];
    const active = list.filter(x => !x.completed);
    const completed = list.filter(x => x.completed);

    const contractTotal = list.reduce(
      (s, x) => s + (Number(x.contractAmount) || 0), 0
    );

    const paidTotal = list.reduce((s, x) =>
      s + (Array.isArray(x.payments)
        ? x.payments.reduce((a, p) => a + (Number(p.amount) || 0), 0)
        : 0), 0
    );

    document.getElementById('kkyActive').textContent = active.length;
    document.getElementById('kkyCompleted').textContent = completed.length;
    document.getElementById('kkyContractTotal').textContent = money(contractTotal);
    document.getElementById('kkyPaidTotal').textContent = money(paidTotal);
    document.getElementById('kkyContractCount').textContent = `${list.length} kayıt`;

    const statusItems = [
      ['Geçici kabul bekleyen', active.filter(x => x.tempAccept !== 'Evet').length],
      ['Kesin kabul bekleyen', active.filter(x => x.finalAccept !== 'Evet').length],
      ['İş bitirme belgesi bekleyen', active.filter(x => x.workCert !== 'Evet').length]
    ];

    document.getElementById('kkyStatusSummary').innerHTML =
      statusItems.map(([label, count]) => `
        <div class="rounded-xl bg-slate-50 border border-slate-100 p-3">
          <div class="text-xs text-slate-500">${label}</div>
          <div class="text-2xl font-bold text-slate-800 mt-1">${count}</div>
        </div>
      `).join('');

    const guaranteePending = active.filter(x => x.guarantee !== 'Evet').length;
    const controlPending = active.filter(x => x.controlOrg !== 'Evet').length;

    document.getElementById('kkyPendingSummary').innerHTML = [
      ['Kontrol teşkilatı bekleyen', controlPending],
      ['Kesin teminat işlemi bekleyen', guaranteePending]
    ].map(([label, count]) => `
      <div class="flex justify-between items-center gap-2 border-b border-slate-100 pb-2">
        <span class="text-sm text-slate-600">${label}</span>
        <strong class="text-slate-800">${count}</strong>
      </div>
    `).join('');

    const today = new Date();
    today.setHours(0, 0, 0, 0);

    const deadlines = active
      .filter(x => x.endDate)
      .map(x => {
        const d = new Date(x.endDate + 'T00:00:00');
        return {
          ...x,
          days: Math.ceil((d - today) / 86400000)
        };
      })
      .filter(x => x.days >= 0)
      .sort((a, b) => a.days - b.days)
      .slice(0, 6);

    document.getElementById('kkyDeadlineRows').innerHTML =
      deadlines.map(x => `
        <tr>
          <td class="font-semibold">${escapeHtml(x.name)}</td>
          <td>${escapeHtml(x.contractor || '—')}</td>
          <td>${dateLabel(x.endDate)}</td>
          <td>
            <span class="kky-pill">
              ${x.days === 0 ? 'Bugün' : x.days + ' gün'}
            </span>
          </td>
        </tr>
      `).join('');

    document.getElementById('kkyNoDeadlines')
      .classList.toggle('hidden', deadlines.length > 0);

    document.getElementById('kkyUpdatedAt').textContent =
      'Son güncelleme: ' + new Date().toLocaleString('tr-TR');
  }

  const originalRenderTable = renderTable;

  renderTable = function () {
    originalRenderTable();
    renderDashboard();
  };

  function showView(view) {
    const isContracts = view === 'contracts';
    dashboard.classList.toggle('hidden', isContracts);
    main.classList.toggle('hidden', !isContracts);

    nav.querySelectorAll('[data-view]').forEach(btn => {
      btn.classList.toggle('active', btn.dataset.view === view);
    });

    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  nav.addEventListener('click', e => {
    const btn = e.target.closest('[data-view]');
    if (!btn || btn.disabled) return;
    showView(btn.dataset.view);
  });

  document.getElementById('kkyGoContracts')
    .addEventListener('click', () => showView('contracts'));

  const addButton = document.getElementById('btnAddNew');
  if (addButton) {
    addButton.addEventListener('click', () => showView('contracts'));
  }

  renderDashboard();
  showView('dashboard');
})();
