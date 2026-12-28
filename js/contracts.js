(function () {
  'use strict';

  const { TABLE_CONTRACTS, STATUS_OPTIONS } = window.KKYConfig;

  const DEFAULT_CONTRACTS = [
    {
      id: 'job-1001',
      name: 'Merkez Hizmet Binası Dış Cephe Mantolama ve Onarım İşi',
      contractor: '',
      contractAmount: 0,
      duration: '120 Gün',
      contractDate: '2026-01-15',
      startDate: '2026-01-22',
      endDate: '2026-05-22',
      payments: [
        { label: 'Hakediş 1', date: '2026-03-01', amount: 1150000.0 },
        { label: 'Hakediş 2', date: '2026-04-15', amount: 1300000.0 }
      ],
      controlOrg: 'Evet',
      tempAccept: 'Evet',
      finalAccept: 'Beklemede',
      workCert: 'Evet',
      guarantee: 'Hayır',
      completed: false
    }
  ];

  let contracts = [];
  let activeTab = 'active';
  let pendingDeleteId = null;
  let currentPaymentsJobId = null;
  let tempFormPayments = [];
  let tempQuickPayments = [];
  let initialized = false;

  const els = () => ({
    connectionBadge: document.getElementById('connectionBadge'),
    fallbackBanner: document.getElementById('fallbackBanner'),
    tableBody: document.getElementById('contractsTableBody'),
    emptyState: document.getElementById('emptyState'),
    emptyStateTitle: document.getElementById('emptyStateTitle'),
    emptyStateDesc: document.getElementById('emptyStateDesc'),
    tableCountBadge: document.getElementById('tableCountBadge'),
    searchInput: document.getElementById('searchInput'),
    statusFilter: document.getElementById('statusFilter'),
    settingsModal: document.getElementById('settingsModal'),
    contractModal: document.getElementById('contractModal'),
    contractForm: document.getElementById('contractForm'),
    paymentsModal: document.getElementById('paymentsModal'),
    deleteModal: document.getElementById('deleteModal'),
    loadingOverlay: document.getElementById('loadingOverlay'),
    loadingText: document.getElementById('loadingText')
  });

  function setLoading(show, text = 'İşlem yapılıyor...') {
    const { loadingOverlay, loadingText } = els();
    if (!loadingOverlay) return;
    if (loadingText) loadingText.textContent = text;
    loadingOverlay.classList.toggle('hidden', !show);
    loadingOverlay.classList.toggle('flex', show);
  }

  function escapeHtml(text) {
    const div = document.createElement('div');
    div.textContent = text == null ? '' : String(text);
    return div.innerHTML;
  }

  function getJobTotalPayment(item) {
    if (!Array.isArray(item.payments)) return 0;
    return item.payments.reduce((sum, p) => sum + (Number(p.amount) || 0), 0);
  }

  function formatCurrency(value) {
    return new Intl.NumberFormat('tr-TR', {
      style: 'currency',
      currency: 'TRY',
      minimumFractionDigits: 2
    }).format(Number(value) || 0);
  }

  function getStatusClasses(status) {
    switch (status) {
      case 'Evet':
        return 'bg-emerald-50 text-emerald-700 border-emerald-200 hover:bg-emerald-100 focus:ring-emerald-500/30';
      case 'Hayır':
        return 'bg-rose-50 text-rose-700 border-rose-200 hover:bg-rose-100 focus:ring-rose-500/30';
      default:
        return 'bg-amber-50 text-amber-700 border-amber-200 hover:bg-amber-100 focus:ring-amber-500/30';
    }
  }

  function setConnectionBadge(mode, label) {
    const { connectionBadge, fallbackBanner } = els();
    if (!connectionBadge) return;

    if (mode === 'connected') {
      connectionBadge.className =
        'inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-semibold rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200';
      connectionBadge.innerHTML = `<span class="w-2 h-2 rounded-full bg-emerald-500"></span><span>${escapeHtml(label || 'Supabase Bağlı')}</span>`;
      fallbackBanner?.classList.add('hidden');
    } else if (mode === 'error') {
      connectionBadge.className =
        'inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-semibold rounded-full bg-rose-50 text-rose-700 border border-rose-200';
      connectionBadge.innerHTML = `<span class="w-2 h-2 rounded-full bg-rose-500"></span><span>${escapeHtml(label || 'Bağlantı Hatası')}</span>`;
      fallbackBanner?.classList.remove('hidden');
    } else {
      connectionBadge.className =
        'inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-semibold rounded-full bg-amber-50 text-amber-700 border border-amber-200';
      connectionBadge.innerHTML = `<span class="w-2 h-2 rounded-full bg-amber-500"></span><span>${escapeHtml(label || 'Yerel Mod (localStorage)')}</span>`;
      fallbackBanner?.classList.remove('hidden');
    }
  }

  async function loadContracts(showSpinner = true) {
    const db = window.KKYDb.getClient();
    if (!db) {
      contracts = window.KKYDb.readLocalContracts(DEFAULT_CONTRACTS);
      window.KKYDb.writeLocalContracts(contracts);
      setConnectionBadge('local', 'Yerel Mod (localStorage)');
      renderTable();
      return;
    }

    if (showSpinner) setLoading(true, 'Supabase verileri yükleniyor...');
    try {
      const { data, error } = await window.KKYDb.safeSelect(
        TABLE_CONTRACTS,
        '*',
        { column: 'updated_at', ascending: false }
      );
      if (error) throw error;
      contracts = (data || []).map(window.KKYDb.mapDbRowToContract);
      setConnectionBadge('connected', 'Supabase Bağlı');
      renderTable();
      window.KKYBus.emit('data:loaded', { module: 'contracts', count: contracts.length });
    } catch (err) {
      console.error('Supabase okuma hatası:', err);
      setConnectionBadge('error', 'Bağlantı Hatası (Yerel Yedek)');
      contracts = window.KKYDb.readLocalContracts(DEFAULT_CONTRACTS);
      renderTable();
      window.KKYAudit.showToast(`Supabase okuma hatası: ${err.message || 'Bilinmeyen hata'}.`, 'error');
    } finally {
      if (showSpinner) setLoading(false);
    }
  }

  async function upsertContract(item, index = 0) {
    window.KKYDb.writeLocalContracts(contracts);
    const db = window.KKYDb.getClient();
    if (!db) return;

    setLoading(true, "Supabase'e kaydediliyor...");
    try {
      const { error } = await db
        .from(TABLE_CONTRACTS)
        .upsert(window.KKYDb.mapContractToDbRow(item, index), { onConflict: 'id' });
      if (error) throw error;
      setConnectionBadge('connected', 'Supabase Bağlı');
      window.KKYBus.emit('data:changed', { module: 'contracts', id: item.id });
    } catch (err) {
      console.error(err);
      setConnectionBadge('error', 'Kayıt Hatası');
      window.KKYAudit.showToast(`Supabase kayıt hatası: ${err.message}`, 'error');
    } finally {
      setLoading(false);
    }
  }

  async function deleteContractFromDb(id) {
    window.KKYDb.writeLocalContracts(contracts);
    const db = window.KKYDb.getClient();
    if (!db) return;

    setLoading(true, "Supabase'den siliniyor...");
    try {
      const { error } = await db.from(TABLE_CONTRACTS).delete().eq('id', id);
      if (error) throw error;
      setConnectionBadge('connected', 'Supabase Bağlı');
      window.KKYBus.emit('data:changed', { module: 'contracts', id });
    } catch (err) {
      console.error(err);
      setConnectionBadge('error', 'Silme Hatası');
      window.KKYAudit.showToast(`Supabase silme hatası: ${err.message}`, 'error');
    } finally {
      setLoading(false);
    }
  }

  function updateSummaryCards() {
    const activeCount = contracts.filter((c) => !c.completed).length;
    const completedCount = contracts.filter((c) => c.completed).length;
    const totalAmount = contracts.reduce((acc, item) => acc + getJobTotalPayment(item), 0);
    const finalPendingCount = contracts.filter((c) => c.finalAccept !== 'Evet').length;

    const setText = (id, val) => {
      const el = document.getElementById(id);
      if (el) el.textContent = val;
    };

    setText('statActiveCount', activeCount);
    setText('statCompletedCount', completedCount);
    setText('statTotalAmount', formatCurrency(totalAmount));
    setText('statFinalPending', finalPendingCount);
    setText('badgeActiveTab', activeCount);
    setText('badgeArchiveTab', completedCount);
  }

  function createStatusSelectHtml(id, field, currentValue, disabled) {
    const optionsHtml = STATUS_OPTIONS.map(
      (opt) => `<option value="${opt}" ${opt === currentValue ? 'selected' : ''} class="bg-white text-slate-800">${opt}</option>`
    ).join('');
    return `
      <select data-id="${escapeHtml(id)}" data-field="${field}" ${disabled ? 'disabled' : ''} onchange="KKYContracts.handleInlineStatusChange(this)"
        class="status-select w-[116px] py-1.5 pl-3 text-xs font-semibold rounded-full border transition cursor-pointer focus:outline-none focus:ring-2 ${getStatusClasses(currentValue)} ${disabled ? 'opacity-60 cursor-not-allowed' : ''}">
        ${optionsHtml}
      </select>
    `;
  }

  function getFilteredContracts() {
    const { searchInput, statusFilter } = els();
    const query = (searchInput?.value || '').trim().toLocaleLowerCase('tr-TR');
    const filter = statusFilter?.value || 'all';

    return contracts.filter((item) => {
      if (activeTab === 'active' && item.completed) return false;
      if (activeTab === 'archive' && !item.completed) return false;
      if (!item.name.toLocaleLowerCase('tr-TR').includes(query)) return false;

      switch (filter) {
        case 'temp_pending':
          return item.tempAccept !== 'Evet';
        case 'final_pending':
          return item.finalAccept !== 'Evet';
        case 'cert_pending':
          return item.workCert !== 'Evet';
        case 'guarantee_pending':
          return item.guarantee !== 'Evet';
        default:
          return true;
      }
    });
  }

  function applyRolePermissionsToUI() {
    const canWrite = window.KKYAuth.canWrite();
    const btnAddNew = document.getElementById('btnAddNew');
    const btnMigrate = document.getElementById('btnMigrateLocal');

    if (btnAddNew) {
      btnAddNew.disabled = !canWrite;
      btnAddNew.classList.toggle('opacity-50', !canWrite);
      btnAddNew.classList.toggle('cursor-not-allowed', !canWrite);
    }
    if (btnMigrate) {
      btnMigrate.disabled = !canWrite;
      btnMigrate.classList.toggle('opacity-50', !canWrite);
    }
    renderTable();
  }

  function renderTable() {
    updateSummaryCards();
    const { tableBody, emptyState, emptyStateTitle, emptyStateDesc, tableCountBadge } = els();
    if (!tableBody) return;

    const canWrite = window.KKYAuth.canWrite();
    const canDelete = window.KKYAuth.canDelete();
    const filtered = getFilteredContracts();

    if (tableCountBadge) tableCountBadge.textContent = `${filtered.length} kayıt`;

    if (filtered.length === 0) {
      tableBody.innerHTML = '';
      emptyState?.classList.remove('hidden');
      if (emptyStateTitle) {
        emptyStateTitle.textContent =
          activeTab === 'archive' ? 'Geçmiş / tamamlanan iş bulunmuyor' : 'Görüntülenecek aktif iş bulunamadı';
      }
      if (emptyStateDesc) {
        emptyStateDesc.textContent =
          'Arama kriterlerinizi değiştirebilir veya yeni bir sözleşmeli iş ekleyebilirsiniz.';
      }
      return;
    }

    emptyState?.classList.add('hidden');
    tableBody.innerHTML = filtered
      .map((item, index) => {
        const totalPaid = getJobTotalPayment(item);
        const paymentCount = Array.isArray(item.payments) ? item.payments.length : 0;
        return `
          <tr class="hover:bg-slate-50/90 transition-colors ${item.completed ? 'bg-slate-50/40' : ''}">
            <td class="py-3.5 px-3 text-center font-semibold text-slate-500">${index + 1}</td>
            <td class="py-3.5 px-4 font-medium text-slate-900">${escapeHtml(item.name)}</td>
            <td class="py-3.5 px-3 text-slate-600">${escapeHtml(item.contractor || '-')}</td>
            <td class="py-3.5 px-3 text-right font-semibold text-slate-700 whitespace-nowrap">${formatCurrency(Number(item.contractAmount) || 0)}</td>
            <td class="py-3.5 px-3 text-slate-600 whitespace-nowrap">${escapeHtml(item.duration)}</td>
            <td class="py-3.5 px-3 whitespace-nowrap">
              <input type="date" value="${escapeHtml(item.contractDate)}" data-id="${escapeHtml(item.id)}" data-field="contractDate" ${!canWrite ? 'disabled' : ''} onchange="KKYContracts.handleInlineDateChange(this)"
                class="text-xs text-slate-700 bg-transparent border border-transparent hover:border-slate-300 focus:border-indigo-500 focus:bg-white rounded-lg px-2 py-1 focus:outline-none transition">
            </td>
            <td class="py-3.5 px-3 whitespace-nowrap">
              <input type="date" value="${escapeHtml(item.startDate)}" data-id="${escapeHtml(item.id)}" data-field="startDate" ${!canWrite ? 'disabled' : ''} onchange="KKYContracts.handleInlineDateChange(this)"
                class="text-xs text-slate-700 bg-transparent border border-transparent hover:border-slate-300 focus:border-indigo-500 focus:bg-white rounded-lg px-2 py-1 focus:outline-none transition">
            </td>
            <td class="py-3.5 px-3 whitespace-nowrap">
              <input type="date" value="${escapeHtml(item.endDate)}" data-id="${escapeHtml(item.id)}" data-field="endDate" ${!canWrite ? 'disabled' : ''} onchange="KKYContracts.handleInlineDateChange(this)"
                class="text-xs text-slate-700 bg-transparent border border-transparent hover:border-slate-300 focus:border-indigo-500 focus:bg-white rounded-lg px-2 py-1 focus:outline-none transition">
            </td>
            <td class="py-3 px-4 text-right whitespace-nowrap">
              <div class="flex flex-col items-end gap-1">
                <span class="font-bold text-slate-900 text-sm">${formatCurrency(totalPaid)}</span>
                <button type="button" onclick="KKYContracts.openPaymentsModal('${escapeHtml(item.id)}')"
                  class="inline-flex items-center gap-1 px-2 py-0.5 text-[11px] font-semibold rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200 hover:bg-emerald-100 transition cursor-pointer">
                  <i class="fa-solid fa-plus text-[9px]"></i>
                  <span>${paymentCount > 0 ? `${paymentCount} Hakediş Yönet` : 'Hakediş Yönet'}</span>
                </button>
              </div>
            </td>
            <td class="py-3.5 px-3 text-center">${createStatusSelectHtml(item.id, 'controlOrg', item.controlOrg, !canWrite)}</td>
            <td class="py-3.5 px-3 text-center">${createStatusSelectHtml(item.id, 'tempAccept', item.tempAccept, !canWrite)}</td>
            <td class="py-3.5 px-3 text-center">${createStatusSelectHtml(item.id, 'finalAccept', item.finalAccept, !canWrite)}</td>
            <td class="py-3.5 px-3 text-center">${createStatusSelectHtml(item.id, 'workCert', item.workCert, !canWrite)}</td>
            <td class="py-3.5 px-3 text-center">${createStatusSelectHtml(item.id, 'guarantee', item.guarantee, !canWrite)}</td>
            <td class="py-3.5 px-3 text-center">
              <label class="inline-flex items-center justify-center p-2 rounded-lg hover:bg-slate-200/60 cursor-pointer">
                <input type="checkbox" ${item.completed ? 'checked' : ''} ${!canWrite ? 'disabled' : ''} data-id="${escapeHtml(item.id)}" onchange="KKYContracts.handleToggleCompleted(this)"
                  class="w-4 h-4 rounded text-indigo-600 focus:ring-indigo-500 border-slate-300 cursor-pointer">
              </label>
            </td>
            <td class="py-3.5 px-4 text-center whitespace-nowrap">
              <div class="inline-flex items-center gap-1.5">
                ${canWrite ? `<button type="button" onclick="KKYContracts.openEditModal('${escapeHtml(item.id)}')" title="Düzenle"
                  class="w-8 h-8 rounded-lg text-indigo-600 bg-indigo-50 hover:bg-indigo-100 flex items-center justify-center transition cursor-pointer">
                  <i class="fa-solid fa-pen-to-square text-xs"></i>
                </button>` : ''}
                ${canDelete ? `<button type="button" onclick="KKYContracts.openDeleteModal('${escapeHtml(item.id)}')" title="Sil"
                  class="w-8 h-8 rounded-lg text-rose-600 bg-rose-50 hover:bg-rose-100 flex items-center justify-center transition cursor-pointer">
                  <i class="fa-solid fa-trash-can text-xs"></i>
                </button>` : ''}
              </div>
            </td>
          </tr>
        `;
      })
      .join('');
  }

  async function handleInlineStatusChange(selectEl) {
    if (!window.KKYAuth.canWrite()) return;
    const idx = contracts.findIndex((c) => c.id === selectEl.dataset.id);
    if (idx === -1) return;
    contracts[idx][selectEl.dataset.field] = selectEl.value;
    selectEl.className = `status-select w-[116px] py-1.5 pl-3 text-xs font-semibold rounded-full border transition cursor-pointer focus:outline-none focus:ring-2 ${getStatusClasses(selectEl.value)}`;
    updateSummaryCards();
    await upsertContract(contracts[idx], idx);
    await window.KKYAudit.logActivity({
      action: 'Durum Güncellendi',
      module: 'Sözleşmeler',
      description: `${contracts[idx].name} — ${selectEl.dataset.field}: ${selectEl.value}`,
      recordId: contracts[idx].id
    });
    window.KKYAudit.showToast('Durum güncellendi.');
  }

  async function handleInlineDateChange(inputEl) {
    if (!window.KKYAuth.canWrite()) return;
    const idx = contracts.findIndex((c) => c.id === inputEl.dataset.id);
    if (idx === -1) return;
    contracts[idx][inputEl.dataset.field] = inputEl.value;
    await upsertContract(contracts[idx], idx);
    window.KKYAudit.showToast('Tarih güncellendi.');
  }

  async function handleToggleCompleted(checkboxEl) {
    if (!window.KKYAuth.canWrite()) return;
    const idx = contracts.findIndex((c) => c.id === checkboxEl.dataset.id);
    if (idx === -1) return;
    contracts[idx].completed = checkboxEl.checked;
    renderTable();
    await upsertContract(contracts[idx], idx);
    window.KKYAudit.showToast(
      contracts[idx].completed ? 'İş "Geçmiş İşler" sekmesine taşındı.' : 'İş "Aktif İşler" sekmesine geri alındı.'
    );
  }

  function renderPaymentRows(container, list, totalEl, mode) {
    if (!container || !totalEl) return;
    if (list.length === 0) {
      container.innerHTML =
        '<div class="text-center py-4 text-xs text-slate-400 border border-dashed border-slate-200 rounded-xl">Henüz hakediş eklenmedi.</div>';
      totalEl.textContent = formatCurrency(0);
      return;
    }
    container.innerHTML = list
      .map(
        (p, idx) => `
          <div class="grid grid-cols-1 sm:grid-cols-12 gap-2 items-center p-2.5 rounded-xl bg-slate-50 border border-slate-200/80">
            <div class="sm:col-span-5">
              <input type="text" value="${escapeHtml(p.label)}" placeholder="Örn: Hakediş ${idx + 1}"
                oninput="KKYContracts.updatePaymentField('${mode}', ${idx}, 'label', this.value)"
                class="w-full px-3 py-2 text-xs bg-white border border-slate-300 rounded-lg">
            </div>
            <div class="sm:col-span-3">
              <input type="date" value="${escapeHtml(p.date || '')}"
                oninput="KKYContracts.updatePaymentField('${mode}', ${idx}, 'date', this.value)"
                class="w-full px-2.5 py-2 text-xs bg-white border border-slate-300 rounded-lg">
            </div>
            <div class="sm:col-span-3">
              <input type="number" step="0.01" min="0" value="${escapeHtml(p.amount)}" placeholder="Tutar (TL)"
                oninput="KKYContracts.updatePaymentField('${mode}', ${idx}, 'amount', this.value)"
                class="w-full px-3 py-2 text-xs bg-white border border-slate-300 rounded-lg text-right font-semibold">
            </div>
            <div class="sm:col-span-1 flex justify-end sm:justify-center">
              <button type="button" onclick="KKYContracts.removePaymentRow('${mode}', ${idx})"
                class="w-8 h-8 rounded-lg text-rose-500 hover:bg-rose-100 flex items-center justify-center transition cursor-pointer">
                <i class="fa-solid fa-trash-can text-xs"></i>
              </button>
            </div>
          </div>
        `
      )
      .join('');
    totalEl.textContent = formatCurrency(list.reduce((acc, p) => acc + (parseFloat(p.amount) || 0), 0));
  }

  function updatePaymentField(mode, idx, field, value) {
    const list = mode === 'form' ? tempFormPayments : tempQuickPayments;
    const totalEl =
      mode === 'form'
        ? document.getElementById('formPaymentsTotal')
        : document.getElementById('quickPaymentsTotal');
    if (!list[idx]) return;
    list[idx][field] = field === 'amount' ? parseFloat(value) || 0 : value;
    if (totalEl) {
      totalEl.textContent = formatCurrency(list.reduce((acc, p) => acc + (parseFloat(p.amount) || 0), 0));
    }
  }

  function removePaymentRow(mode, idx) {
    if (mode === 'form') {
      tempFormPayments.splice(idx, 1);
      renderPaymentRows(
        document.getElementById('formPaymentsContainer'),
        tempFormPayments,
        document.getElementById('formPaymentsTotal'),
        'form'
      );
    } else {
      tempQuickPayments.splice(idx, 1);
      renderPaymentRows(
        document.getElementById('quickPaymentsList'),
        tempQuickPayments,
        document.getElementById('quickPaymentsTotal'),
        'quick'
      );
    }
  }

  function openSettingsModal() {
    const { settingsModal } = els();
    if (!settingsModal) return;
    const cfg = window.KKYDb.readConfig();
    document.getElementById('sbUrlInput').value = cfg.url;
    document.getElementById('sbKeyInput').value = cfg.anonKey;
    settingsModal.classList.remove('hidden');
    settingsModal.classList.add('flex');
  }

  function closeSettingsModal() {
    const { settingsModal } = els();
    settingsModal?.classList.add('hidden');
    settingsModal?.classList.remove('flex');
  }

  function openAddModal() {
    if (!window.KKYAuth.canWrite()) return;
    const { contractModal, contractForm } = els();
    contractForm?.reset();
    document.getElementById('fieldId').value = '';
    document.getElementById('fieldControlOrg').value = 'Beklemede';
    document.getElementById('fieldTempAccept').value = 'Beklemede';
    document.getElementById('fieldFinalAccept').value = 'Beklemede';
    document.getElementById('fieldWorkCert').value = 'Hayır';
    document.getElementById('fieldGuarantee').value = 'Hayır';
    document.getElementById('fieldCompleted').checked = activeTab === 'archive';
    tempFormPayments = [{ label: 'Hakediş 1', date: new Date().toISOString().slice(0, 10), amount: 0 }];
    renderPaymentRows(
      document.getElementById('formPaymentsContainer'),
      tempFormPayments,
      document.getElementById('formPaymentsTotal'),
      'form'
    );
    document.getElementById('modalTitle').textContent = 'Yeni Sözleşmeli İş Ekle';
    document.getElementById('modalIcon').className = 'fa-solid fa-plus';
    contractModal?.classList.remove('hidden');
    contractModal?.classList.add('flex');
  }

  function openEditModal(id) {
    if (!window.KKYAuth.canWrite()) return;
    const record = contracts.find((c) => c.id === id);
    if (!record) return;
    const { contractModal } = els();
    document.getElementById('fieldId').value = record.id;
    document.getElementById('fieldName').value = record.name;
    document.getElementById('fieldContractor').value = record.contractor || '';
    document.getElementById('fieldContractAmount').value = record.contractAmount ?? '';
    document.getElementById('fieldDuration').value = record.duration;
    document.getElementById('fieldContractDate').value = record.contractDate;
    document.getElementById('fieldStartDate').value = record.startDate;
    document.getElementById('fieldEndDate').value = record.endDate;
    document.getElementById('fieldControlOrg').value = record.controlOrg;
    document.getElementById('fieldTempAccept').value = record.tempAccept;
    document.getElementById('fieldFinalAccept').value = record.finalAccept;
    document.getElementById('fieldWorkCert').value = record.workCert;
    document.getElementById('fieldGuarantee').value = record.guarantee;
    document.getElementById('fieldCompleted').checked = Boolean(record.completed);
    tempFormPayments = JSON.parse(JSON.stringify(Array.isArray(record.payments) ? record.payments : []));
    renderPaymentRows(
      document.getElementById('formPaymentsContainer'),
      tempFormPayments,
      document.getElementById('formPaymentsTotal'),
      'form'
    );
    document.getElementById('modalTitle').textContent = 'Sözleşmeli İşi Düzenle';
    document.getElementById('modalIcon').className = 'fa-solid fa-pen-to-square';
    contractModal?.classList.remove('hidden');
    contractModal?.classList.add('flex');
  }

  function closeContractModal() {
    const { contractModal } = els();
    contractModal?.classList.add('hidden');
    contractModal?.classList.remove('flex');
  }

  function openPaymentsModal(id) {
    const record = contracts.find((c) => c.id === id);
    if (!record) return;
    const { paymentsModal } = els();
    currentPaymentsJobId = id;
    document.getElementById('paymentsModalJobName').textContent = record.name;
    tempQuickPayments = JSON.parse(JSON.stringify(Array.isArray(record.payments) ? record.payments : []));
    renderPaymentRows(
      document.getElementById('quickPaymentsList'),
      tempQuickPayments,
      document.getElementById('quickPaymentsTotal'),
      'quick'
    );
    paymentsModal?.classList.remove('hidden');
    paymentsModal?.classList.add('flex');
  }

  function closePaymentsModal() {
    const { paymentsModal } = els();
    currentPaymentsJobId = null;
    paymentsModal?.classList.add('hidden');
    paymentsModal?.classList.remove('flex');
  }

  function openDeleteModal(id) {
    if (!window.KKYAuth.canDelete()) return;
    const record = contracts.find((c) => c.id === id);
    if (!record) return;
    const { deleteModal } = els();
    pendingDeleteId = id;
    document.getElementById('deleteModalText').textContent =
      `"${record.name}" adlı iş kaydı kalıcı olarak silinecektir. Onaylıyor musunuz?`;
    deleteModal?.classList.remove('hidden');
    deleteModal?.classList.add('flex');
  }

  function closeDeleteModal() {
    const { deleteModal } = els();
    pendingDeleteId = null;
    deleteModal?.classList.add('hidden');
    deleteModal?.classList.remove('flex');
  }

  function exportToCsv() {
    if (contracts.length === 0) {
      window.KKYAudit.showToast('Dışa aktarılacak kayıt bulunamadı.', 'error');
      return;
    }
    const headers = [
      'Sıra No',
      'Sözleşme Durumu',
      'İşin Adı',
      'Yüklenici Firma',
      'Sözleşme Tutarı (TL)',
      'İşin Süresi',
      'Sözleşme Tarihi',
      'İşin Başlangıç Tarihi',
      'Bitiş Tarihi',
      'Toplam Ödenen Hakediş (TL)',
      'Kontrol Teşkilatı',
      'Geçici Kabul',
      'Kesin Kabul',
      'İş Bitirme Belgesi',
      'Kesin Teminat'
    ];
    const esc = (v) => `"${String(v == null ? '' : v).replace(/"/g, '""')}"`;
    const rows = contracts.map((item, idx) =>
      [
        idx + 1,
        item.completed ? 'Tamamlandı' : 'Aktif',
        item.name,
        item.contractor || '',
        Number(item.contractAmount || 0).toFixed(2).replace('.', ','),
        item.duration,
        item.contractDate,
        item.startDate,
        item.endDate,
        getJobTotalPayment(item).toFixed(2).replace('.', ','),
        item.controlOrg,
        item.tempAccept,
        item.finalAccept,
        item.workCert,
        item.guarantee
      ]
        .map(esc)
        .join(';')
    );

    const blob = new Blob(['\uFEFF' + [headers.map(esc).join(';'), ...rows].join('\r\n')], {
      type: 'text/csv;charset=utf-8;'
    });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.setAttribute('download', `sozlesmeli_isler_${new Date().toISOString().slice(0, 10)}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
    window.KKYAudit.showToast('Excel / CSV dosyası indirildi.');
  }

  function switchTab(tab) {
    activeTab = tab;
    const tabActive = document.getElementById('tabActive');
    const tabArchive = document.getElementById('tabArchive');
    const badgeActive = document.getElementById('badgeActiveTab');
    const badgeArchive = document.getElementById('badgeArchiveTab');

    if (tab === 'active') {
      tabActive.className =
        'inline-flex items-center gap-2 px-4 py-2.5 text-sm font-semibold rounded-t-xl border-b-2 border-indigo-600 text-indigo-700 bg-white transition cursor-pointer';
      badgeActive.className = 'px-2 py-0.5 text-xs font-bold rounded-full bg-indigo-100 text-indigo-700';
      tabArchive.className =
        'inline-flex items-center gap-2 px-4 py-2.5 text-sm font-medium rounded-t-xl border-b-2 border-transparent text-slate-500 hover:text-slate-800 hover:bg-slate-100/70 transition cursor-pointer';
      badgeArchive.className = 'px-2 py-0.5 text-xs font-bold rounded-full bg-slate-200 text-slate-700';
    } else {
      tabArchive.className =
        'inline-flex items-center gap-2 px-4 py-2.5 text-sm font-semibold rounded-t-xl border-b-2 border-indigo-600 text-indigo-700 bg-white transition cursor-pointer';
      badgeArchive.className = 'px-2 py-0.5 text-xs font-bold rounded-full bg-indigo-100 text-indigo-700';
      tabActive.className =
        'inline-flex items-center gap-2 px-4 py-2.5 text-sm font-medium rounded-t-xl border-b-2 border-transparent text-slate-500 hover:text-slate-800 hover:bg-slate-100/70 transition cursor-pointer';
      badgeActive.className = 'px-2 py-0.5 text-xs font-bold rounded-full bg-slate-200 text-slate-700';
    }
    renderTable();
  }

  function bindEvents() {
    if (initialized) return;
    initialized = true;

    const { searchInput, statusFilter, contractForm } = els();

    document.getElementById('tabActive')?.addEventListener('click', () => switchTab('active'));
    document.getElementById('tabArchive')?.addEventListener('click', () => switchTab('archive'));
    document.getElementById('btnRefreshData')?.addEventListener('click', () => loadContracts(true));
    document.getElementById('btnOpenSettings')?.addEventListener('click', openSettingsModal);
    document.getElementById('btnBannerSettings')?.addEventListener('click', openSettingsModal);
    document.getElementById('btnCloseSettings')?.addEventListener('click', closeSettingsModal);
    document.getElementById('btnExportCsv')?.addEventListener('click', exportToCsv);
    document.getElementById('btnAddNew')?.addEventListener('click', openAddModal);
    document.getElementById('btnCloseModal')?.addEventListener('click', closeContractModal);
    document.getElementById('btnCancelModal')?.addEventListener('click', closeContractModal);
    document.getElementById('btnClosePaymentsModal')?.addEventListener('click', closePaymentsModal);
    document.getElementById('btnCancelPaymentsModal')?.addEventListener('click', closePaymentsModal);
    document.getElementById('btnCancelDelete')?.addEventListener('click', closeDeleteModal);
    document.getElementById('btnSignOut')?.addEventListener('click', () => window.KKYAuth.signOut());

    document.getElementById('btnMigrateLocal')?.addEventListener('click', async () => {
      const db = window.KKYDb.getClient();
      if (!db) {
        window.KKYAudit.showToast('Önce Supabase bağlantısını kurun.', 'error');
        openSettingsModal();
        return;
      }
      const localData = window.KKYDb.readLocalContracts([]);
      if (!localData.length) {
        window.KKYAudit.showToast('Aktarılacak yerel kayıt bulunamadı.', 'error');
        return;
      }
      setLoading(true, `${localData.length} yerel kayıt aktarılıyor...`);
      try {
        const rows = localData.map((item, idx) => window.KKYDb.mapContractToDbRow(item, idx));
        const { error } = await db.from(TABLE_CONTRACTS).upsert(rows, { onConflict: 'id' });
        if (error) throw error;
        window.KKYAudit.showToast(`${rows.length} kayıt aktarıldı.`);
        await loadContracts(false);
      } catch (err) {
        window.KKYAudit.showToast(`Aktarım hatası: ${err.message}`, 'error');
      } finally {
        setLoading(false);
      }
    });

    document.getElementById('btnCopySql')?.addEventListener('click', () => {
      const ta = document.createElement('textarea');
      ta.value = document.getElementById('sqlSnippet')?.textContent || '';
      document.body.appendChild(ta);
      ta.select();
      document.execCommand('copy');
      document.body.removeChild(ta);
      window.KKYAudit.showToast('SQL şeması kopyalandı.');
    });

    document.getElementById('btnTestConnection')?.addEventListener('click', async () => {
      const url = document.getElementById('sbUrlInput').value.trim();
      const anonKey = document.getElementById('sbKeyInput').value.trim();
      if (!url || !anonKey) {
        window.KKYAudit.showToast('URL ve Anon Key girin.', 'error');
        return;
      }
      setLoading(true, 'Bağlantı test ediliyor...');
      try {
        const tempClient = window.KKYDb.getClient(true, { url, anonKey });
        const { error } = await tempClient.from(TABLE_CONTRACTS).select('id').limit(1);
        if (error) throw error;
        window.KKYAudit.showToast('Supabase bağlantısı başarılı!');
      } catch (err) {
        window.KKYAudit.showToast(`Bağlantı hatası: ${err.message}`, 'error');
      } finally {
        setLoading(false);
      }
    });

    document.getElementById('btnSaveSettings')?.addEventListener('click', async () => {
      const url = document.getElementById('sbUrlInput').value.trim();
      const anonKey = document.getElementById('sbKeyInput').value.trim();
      const res = window.KKYDb.saveConfig(url, anonKey);
      if (!res.ok) {
        window.KKYAudit.showToast(res.error, 'error');
        return;
      }
      closeSettingsModal();
      await loadContracts(true);
    });

    document.getElementById('btnClearSettings')?.addEventListener('click', async () => {
      window.KKYDb.clearConfig();
      closeSettingsModal();
      await loadContracts(true);
      window.KKYAudit.showToast('Varsayılan ayarlar yüklendi.');
    });

    document.getElementById('btnFormAddPayment')?.addEventListener('click', () => {
      tempFormPayments.push({
        label: `Hakediş ${tempFormPayments.length + 1}`,
        date: new Date().toISOString().slice(0, 10),
        amount: 0
      });
      renderPaymentRows(
        document.getElementById('formPaymentsContainer'),
        tempFormPayments,
        document.getElementById('formPaymentsTotal'),
        'form'
      );
    });

    document.getElementById('btnQuickAddPayment')?.addEventListener('click', () => {
      tempQuickPayments.push({
        label: `Hakediş ${tempQuickPayments.length + 1}`,
        date: new Date().toISOString().slice(0, 10),
        amount: 0
      });
      renderPaymentRows(
        document.getElementById('quickPaymentsList'),
        tempQuickPayments,
        document.getElementById('quickPaymentsTotal'),
        'quick'
      );
    });

    contractForm?.addEventListener('submit', async (e) => {
      e.preventDefault();
      if (!window.KKYAuth.canWrite()) return;

      const id = document.getElementById('fieldId').value;
      const cleanedPayments = tempFormPayments
        .filter((p) => (p.label && p.label.trim() !== '') || Number(p.amount) > 0)
        .map((p, i) => ({
          label: (p.label || '').trim() || `Hakediş ${i + 1}`,
          date: p.date || '',
          amount: Number(p.amount) || 0
        }));

      const payload = {
        id: id || `job-${Date.now()}`,
        name: document.getElementById('fieldName').value.trim(),
        contractor: document.getElementById('fieldContractor').value.trim(),
        contractAmount: Number(document.getElementById('fieldContractAmount').value) || 0,
        duration: document.getElementById('fieldDuration').value.trim(),
        contractDate: document.getElementById('fieldContractDate').value,
        startDate: document.getElementById('fieldStartDate').value,
        endDate: document.getElementById('fieldEndDate').value,
        payments: cleanedPayments,
        controlOrg: document.getElementById('fieldControlOrg').value,
        tempAccept: document.getElementById('fieldTempAccept').value,
        finalAccept: document.getElementById('fieldFinalAccept').value,
        workCert: document.getElementById('fieldWorkCert').value,
        guarantee: document.getElementById('fieldGuarantee').value,
        completed: document.getElementById('fieldCompleted').checked
      };

      let targetIndex = 0;
      if (id) {
        targetIndex = contracts.findIndex((c) => c.id === id);
        if (targetIndex !== -1) contracts[targetIndex] = payload;
      } else {
        contracts.unshift(payload);
      }

      renderTable();
      closeContractModal();
      await upsertContract(payload, targetIndex);
      await window.KKYAudit.logActivity({
        action: id ? 'Sözleşme Güncellendi' : 'Yeni Sözleşme Eklendi',
        module: 'Sözleşmeler',
        description: payload.name,
        recordId: payload.id
      });
      window.KKYAudit.showToast(id ? 'Kayıt güncellendi.' : 'Yeni sözleşmeli iş eklendi.');
    });

    document.getElementById('btnSavePaymentsModal')?.addEventListener('click', async () => {
      if (!currentPaymentsJobId || !window.KKYAuth.canWrite()) return;
      const idx = contracts.findIndex((c) => c.id === currentPaymentsJobId);
      if (idx === -1) return;
      contracts[idx].payments = tempQuickPayments
        .filter((p) => (p.label && p.label.trim() !== '') || Number(p.amount) > 0)
        .map((p, i) => ({
          label: (p.label || '').trim() || `Hakediş ${i + 1}`,
          date: p.date || '',
          amount: Number(p.amount) || 0
        }));

      renderTable();
      closePaymentsModal();
      await upsertContract(contracts[idx], idx);
      window.KKYAudit.showToast('Hakediş ödemeleri kaydedildi.');
    });

    document.getElementById('btnConfirmDelete')?.addEventListener('click', async () => {
      if (!pendingDeleteId || !window.KKYAuth.canDelete()) return;
      const idToDelete = pendingDeleteId;
      const target = contracts.find((c) => c.id === idToDelete);
      contracts = contracts.filter((c) => c.id !== idToDelete);
      renderTable();
      closeDeleteModal();
      await deleteContractFromDb(idToDelete);
      await window.KKYAudit.logActivity({
        action: 'Sözleşme Silindi',
        module: 'Sözleşmeler',
        description: target?.name || idToDelete,
        recordId: idToDelete
      });
      window.KKYAudit.showToast('Kayıt silindi.');
    });

    searchInput?.addEventListener('input', renderTable);
    statusFilter?.addEventListener('change', renderTable);
    document.getElementById('btnResetFilters')?.addEventListener('click', () => {
      if (searchInput) searchInput.value = '';
      if (statusFilter) statusFilter.value = 'all';
      renderTable();
    });

    window.KKYBus?.on('auth:ready', () => {
      applyRolePermissionsToUI();
    });
  }

  window.KKYContracts = Object.freeze({
    init: () => {
      bindEvents();
      applyRolePermissionsToUI();
    },
    loadContracts,
    renderTable,
    applyRolePermissionsToUI,
    openAddModal,
    openEditModal,
    openPaymentsModal,
    openDeleteModal,
    handleInlineStatusChange,
    handleInlineDateChange,
    handleToggleCompleted,
    updatePaymentField,
    removePaymentRow,
    getContracts: () => contracts.slice()
  });
})();
