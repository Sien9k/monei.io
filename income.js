// ============================================================================
// DOMPT - INCOME.JS (MODUL POS PEMASUKAN, RIWAYAT MASUK & ALOKASI BUDGET)
// ============================================================================

let cachedIncomePockets = [];
let cachedIncomes = [];
let cachedAllocations = [];

function safeEscapeIncome(str) {
    if (typeof window.escapeHtml === 'function') return window.escapeHtml(str);
    return String(str ?? '')
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#39;');
}

function renderKerangkaPemasukan() {
    const container = document.getElementById('income-module-container');
    if (!container || container.dataset.initialized === '1') return;
    container.dataset.initialized = '1';

    container.innerHTML = `
        <div class="pocket-section-header">
            <strong style="font-size:0.9375rem;">Pos Pemasukan</strong>
            <button type="button" id="btnTambahPocketMasuk" class="btn-ghost" style="color:var(--accent-indigo);">
                <i class="fa-solid fa-plus"></i> Pos Baru
            </button>
        </div>
        <div id="listIncomePockets" class="pocket-grid"></div>
        <details class="clean-accordion">
            <summary>
                <span><i class="fa-solid fa-diagram-project" style="color:var(--accent-indigo); margin-right:6px;"></i> Riwayat Alokasi ke Budget <span id="badgeCountAllocations" style="font-size:0.75rem; color:var(--text-secondary); font-weight:600;">(0)</span></span>
                <i class="fa-solid fa-chevron-down" style="color:var(--text-secondary);"></i>
            </summary>
            <div class="accordion-content">
                <div id="listRiwayatAlokasiContainer" style="display:flex; flex-direction:column; gap:8px;">
                    <p style="font-size:0.75rem; color:var(--text-secondary); text-align:center; padding:8px 0;">Belum ada riwayat alokasi pos ke budget.</p>
                </div>
            </div>
        </details>
    `;

    const tglEl = document.getElementById('incomeTanggal');
    if (tglEl && typeof window.getTanggalHariIni === 'function') {
        tglEl.value = window.getTanggalHariIni();
    }
}

function hitungRingkasanPerPocket() {
    const map = {};
    cachedIncomePockets.forEach(p => {
        map[p.name] = {
            id: p.id,
            name: p.name,
            totalMasuk: 0,
            terpotong: safeFloat(p.allocated_amount),
            sisa: 0
        };
    });
    cachedIncomes.forEach(inc => {
        const pName = inc.pocket_name || 'Umum';
        if (!map[pName]) {
            map[pName] = { id: null, name: pName, totalMasuk: 0, terpotong: 0, sisa: 0 };
        }
        map[pName].totalMasuk += safeFloat(inc.amount);
    });
    Object.values(map).forEach(item => {
        item.sisa = item.totalMasuk - item.terpotong;
    });
    return map;
}

function cekSisaPocketPemasukan(pocketName) {
    const ringkasan = hitungRingkasanPerPocket();
    return ringkasan[pocketName] ? ringkasan[pocketName].sisa : 0;
}
window.cekSisaPocketPemasukan = cekSisaPocketPemasukan;

function renderDropdownSumberPocketBudget() {
    const ringkasan = hitungRingkasanPerPocket();
    const list = Object.values(ringkasan).filter(p => p.id !== null);

    const budgetSelect = document.getElementById('budgetSourceIncomePocket');
    if (budgetSelect) {
        const prev = budgetSelect.value;
        let html = '<option value="">-- Tanpa potong pos pemasukan --</option>';
        list.forEach(p => {
            html += `<option value="${safeEscapeIncome(p.name)}">${safeEscapeIncome(p.name)} (Sisa Rp ${p.sisa.toLocaleString('id-ID')})</option>`;
        });
        budgetSelect.innerHTML = html;
        if (prev && list.some(p => p.name === prev)) budgetSelect.value = prev;
        if (typeof window.syncGlassSelect === 'function') window.syncGlassSelect(budgetSelect);
    }

    ['incomePocketSelect', 'editIncomePocket'].forEach(selectId => {
        const sel = document.getElementById(selectId);
        if (!sel) return;
        const prevVal = sel.value;
        let html = '<option value="">-- Pilih Pos --</option>';
        list.forEach(p => {
            html += `<option value="${safeEscapeIncome(p.name)}">${safeEscapeIncome(p.name)}</option>`;
        });
        sel.innerHTML = html;
        if (prevVal && list.some(p => p.name === prevVal)) sel.value = prevVal;
        else if (selectId === 'incomePocketSelect' && list.length === 1) sel.value = list[0].name;
        if (typeof window.syncGlassSelect === 'function') window.syncGlassSelect(sel);
    });
}
window.renderDropdownSumberPocketBudget = renderDropdownSumberPocketBudget;

async function tambahPocketPemasukanBaru() {
    const namaRaw = await showPromptDialog(
        'Masukkan nama pos pemasukan baru (contoh: Gaji Utama, Freelance, Bonus):',
        'Nama pos...',
        'Buat Pos Pemasukan'
    );
    if (!namaRaw) return;
    const nama = namaRaw.trim();
    if (!nama) return;

    await runWithLock('create-income-pocket', document.getElementById('btnTambahPocketMasuk'), async () => {
        try {
            const userId = await getCurrentUserId();
            const { error } = await supabaseClient
                .from('income_pockets')
                .insert([{ user_id: userId, name: nama, allocated_amount: 0 }]);
            if (error) {
                if (error.code === '23505') return showToast(`Pos "${nama}" sudah ada.`, 'warning');
                throw error;
            }
            showToast(`Pos "${nama}" berhasil disimpan.`, 'success');
            await muatDataPemasukan();
        } catch (err) {
            showToast('Gagal membuat pos: ' + err.message, 'error');
        }
    });
}

async function hapusPocketPemasukan(pocketId, pocketName, triggerBtn = null) {
    const ringkasan = hitungRingkasanPerPocket();
    const info = ringkasan[pocketName];
    if (info && (info.totalMasuk > 0 || info.terpotong > 0)) {
        const lanjut = await showConfirmDialog(
            `Pos "${pocketName}" memiliki riwayat pemasukan Rp ${info.totalMasuk.toLocaleString('id-ID')} dan alokasi Rp ${info.terpotong.toLocaleString('id-ID')}. Menghapus pos hanya menghapus wadah tanpa menghapus riwayat transaksi. Lanjutkan?`,
            'Konfirmasi Hapus Pos',
            'Tetap Hapus'
        );
        if (!lanjut) return;
    } else {
        const ok = await showConfirmDialog(`Hapus pos "${pocketName}"?`, 'Hapus Pos Pemasukan', 'Hapus');
        if (!ok) return;
    }

    await runWithLock(`delete-pocket-${pocketId}`, triggerBtn, async () => {
        try {
            const userId = await getCurrentUserId();
            const { error } = await supabaseClient
                .from('income_pockets')
                .delete()
                .eq('id', pocketId)
                .eq('user_id', userId);
            if (error) throw error;
            showToast(`Pos "${pocketName}" dihapus.`, 'success');
            await muatDataPemasukan();
        } catch (err) {
            showToast('Gagal menghapus pos: ' + err.message, 'error');
        }
    });
}
window.hapusPocketPemasukan = hapusPocketPemasukan;

function bukaEditPemasukan(incomeId) {
    const inc = cachedIncomes.find(i => String(i.id) === String(incomeId));
    const modal = document.getElementById('modalEditPemasukan');
    if (!inc || !modal) return showToast('Data pemasukan tidak ditemukan.', 'warning');

    document.getElementById('editIncomeId').value = inc.id;
    const nomEl = document.getElementById('editIncomeNominal');
    nomEl.value = String(safeFloat(inc.amount)).replace('.', ',');
    if (typeof window.formatRupiahRealtime === 'function') window.formatRupiahRealtime(nomEl);

    const pocketSel = document.getElementById('editIncomePocket');
    if (pocketSel) {
        pocketSel.value = inc.pocket_name || '';
        if (typeof window.syncGlassSelect === 'function') window.syncGlassSelect(pocketSel);
    }

    const dompetSel = document.getElementById('editIncomeDompet');
    if (dompetSel) {
        dompetSel.value = inc.asset_id || '';
        if (typeof window.syncGlassSelect === 'function') window.syncGlassSelect(dompetSel);
    }

    document.getElementById('editIncomeTanggal').value = String(inc.income_date || getTanggalHariIni()).substring(0, 10);
    document.getElementById('editIncomeCatatan').value = inc.notes || '';
    modal.style.display = 'flex';
}
window.bukaEditPemasukan = bukaEditPemasukan;

async function hapusItemPemasukan(incomeId, triggerBtn = null) {
    const ok = await showConfirmDialog('Hapus catatan pemasukan ini? Saldo dompet terkait akan dikurangi kembali.', 'Hapus Pemasukan', 'Hapus');
    if (!ok) return;

    await runWithLock(`delete-income-${incomeId}`, triggerBtn, async () => {
        try {
            const { error } = await supabaseClient.rpc('rpc_delete_income', {
                p_income_id: incomeId
            });
            if (error) throw error;

            showToast('Catatan pemasukan dihapus & saldo dikoreksi.', 'success');
            await muatDataPemasukan();
            if (typeof window.syncSemuaTampilan === 'function') await window.syncSemuaTampilan();
        } catch (err) {
            showToast('Gagal menghapus pemasukan: ' + err.message, 'error');
        }
    });
}
window.hapusItemPemasukan = hapusItemPemasukan;

function renderRiwayatAlokasi() {
    const container = document.getElementById('listRiwayatAlokasiContainer');
    const badge = document.getElementById('badgeCountAllocations');
    if (badge) badge.textContent = `(${cachedAllocations.length})`;
    if (!container) return;

    if (cachedAllocations.length === 0) {
        container.innerHTML = `<p style="font-size:0.75rem; color:var(--text-secondary); text-align:center; padding:8px 0;">Belum ada riwayat alokasi pos ke budget.</p>`;
        return;
    }

    container.innerHTML = cachedAllocations.map(al => {
        const pocketLabel = safeEscapeIncome(al.income_category || 'Pos');
        const katName = safeEscapeIncome((typeof mapKategori !== 'undefined' && mapKategori[al.budget_category_id]) ? mapKategori[al.budget_category_id] : 'Budget');
        const dateStr = safeEscapeIncome(String(al.alloc_date || '').substring(0, 10));
        const isReversed = al.status === 'REVERSED';
        const badgeStyle = isReversed
            ? 'background:var(--surface-muted); color:var(--text-secondary); text-decoration:line-through;'
            : 'background:var(--accent-indigo-soft); color:var(--accent-indigo);';

        return `
            <div style="display:flex; justify-content:space-between; align-items:center; gap:8px; padding:10px 12px; border-radius:12px; background:var(--surface-muted);">
                <div style="min-width:0; flex:1;">
                    <div style="font-size:0.8125rem; font-weight:700; color:var(--text-primary);">
                        ${pocketLabel} &rarr; ${katName}
                    </div>
                    <div style="font-size:0.75rem; color:var(--text-secondary); margin-top:2px;">
                        ${dateStr}${al.notes ? ' • ' + safeEscapeIncome(al.notes) : ''}
                    </div>
                </div>
                <div style="text-align:right; flex-shrink:0;">
                    <div style="font-size:0.8125rem; font-weight:800; font-variant-numeric:tabular-nums; color:${isReversed ? 'var(--text-secondary)' : 'var(--accent-indigo)'};">
                        Rp ${safeFloat(al.amount).toLocaleString('id-ID')}
                    </div>
                    <span style="display:inline-block; font-size:0.75rem; font-weight:700; padding:2px 8px; border-radius:99px; ${badgeStyle}">
                        ${isReversed ? 'Dikembalikan' : 'Aktif'}
                    </span>
                </div>
            </div>
        `;
    }).join('');
}

async function muatDataPemasukan() {
    renderKerangkaPemasukan();
    try {
        const userId = await getCurrentUserId();
        const fetcher = typeof window.fetchAllRows === 'function'
            ? window.fetchAllRows
            : async (fn) => { const { data, error } = await fn(); if (error) throw error; return data || []; };

        const [pockets, incomes, allocations] = await Promise.all([
            fetcher(() => supabaseClient
                .from('income_pockets')
                .select('*')
                .eq('user_id', userId)
                .order('created_at', { ascending: true })
                .order('id', { ascending: true })),
            fetcher(() => supabaseClient
                .from('incomes')
                .select('*')
                .eq('user_id', userId)
                .order('income_date', { ascending: false })
                .order('created_at', { ascending: false })
                .order('id', { ascending: false })),
            fetcher(() => supabaseClient
                .from('income_allocations')
                .select('*')
                .eq('user_id', userId)
                .order('created_at', { ascending: false })
                .order('id', { ascending: false }))
        ]);

        cachedIncomePockets = pockets || [];
        cachedIncomes = incomes || [];
        cachedAllocations = allocations || [];

        const ringkasan = hitungRingkasanPerPocket();
        const daftarPocket = Object.values(ringkasan).filter(p => p.id !== null);

        const pocketGridEl = document.getElementById('listIncomePockets');
        if (pocketGridEl) {
            if (daftarPocket.length === 0) {
                pocketGridEl.innerHTML = `
                    <div class="pocket-card jago-create-pocket-card" style="grid-column: span 2; min-height: 112px;" data-income-action="new-pocket">
                        <div class="jago-plus-circle"><i class="fa-solid fa-plus"></i></div>
                        <div style="font-size:0.875rem; font-weight:700;">Buat Pos Pemasukan Pertama</div>
                        <div class="pocket-sub">Misal: Gaji, Freelance, atau Bonus</div>
                    </div>`;
            } else {
                pocketGridEl.innerHTML = daftarPocket.map(p => {
                    const persenTerpakai = p.totalMasuk > 0 ? Math.min(100, Math.round((p.terpotong / p.totalMasuk) * 100)) : 0;
                    const safeNameHtml = safeEscapeIncome(p.name);
                    return `
                        <div class="pocket-card">
                            <div>
                                <div style="display:flex; justify-content:space-between; align-items:center;">
                                    <div class="pocket-icon"><i class="fa-solid fa-sack-dollar"></i></div>
                                    <button type="button" class="btn-ghost btn-danger-soft tx-action-btn" data-income-action="delete-pocket" data-id="${safeEscapeIncome(p.id)}" data-name="${safeNameHtml}" title="Hapus Pos"><i class="fa-solid fa-trash"></i></button>
                                </div>
                                <div class="pocket-name">${safeNameHtml}</div>
                                <div class="pocket-sisa" style="color:${p.sisa < 0 ? 'var(--semantic-red)' : 'var(--semantic-green)'};">Rp ${p.sisa.toLocaleString('id-ID')}</div>
                                <div class="pocket-sub">Masuk: Rp ${p.totalMasuk.toLocaleString('id-ID')}</div>
                            </div>
                            <div>
                                <div class="pocket-bar"><div class="pocket-bar-fill" style="width:${persenTerpakai}%; background:var(--accent-indigo);"></div></div>
                                <div class="pocket-sub" style="margin-top:6px;">Dialokasikan: Rp ${p.terpotong.toLocaleString('id-ID')}</div>
                            </div>
                        </div>`;
                }).join('');
            }
        }

        const riwayatEl = document.getElementById('listRiwayatPemasukan');
        const jumlahEl = document.getElementById('infoJumlahPemasukan');
        const totalEl = document.getElementById('infoTotalPemasukan');
        const totalMasukSemua = cachedIncomes.reduce((s, i) => s + safeFloat(i.amount), 0);
        if (jumlahEl) jumlahEl.textContent = `${cachedIncomes.length} catatan`;
        if (totalEl) totalEl.textContent = `Total: Rp ${totalMasukSemua.toLocaleString('id-ID')}`;

        if (riwayatEl) {
            if (cachedIncomes.length === 0) {
                riwayatEl.innerHTML = '<p style="font-size:0.8125rem; color:var(--text-secondary); text-align:center; padding:16px 0;">Belum ada pemasukan tercatat.</p>';
            } else {
                riwayatEl.innerHTML = cachedIncomes.map(inc => {
                    const pLabel = safeEscapeIncome(inc.pocket_name || 'Umum');
                    const walletTag = (inc.asset_id && typeof mapDompet !== 'undefined' && mapDompet[inc.asset_id])
                        ? `[${safeEscapeIncome(mapDompet[inc.asset_id].name)}]`
                        : '';
                    const tglLabel = String(inc.income_date || '').substring(0, 10);
                    const subLine = [walletTag, safeEscapeIncome(inc.notes || 'Pemasukan'), tglLabel].filter(Boolean).join(' • ');
                    return `
                        <div class="tx-row">
                            <div class="tx-left">
                                <div class="tx-avatar income"><i class="fa-solid fa-arrow-down"></i></div>
                                <div style="min-width:0;">
                                    <div class="tx-title">${pLabel}</div>
                                    <div class="tx-note">${subLine}</div>
                                </div>
                            </div>
                            <div style="display:flex; align-items:center; gap:6px;">
                                <span class="tx-amount income">+Rp ${safeFloat(inc.amount).toLocaleString('id-ID')}</span>
                                <button type="button" data-income-action="edit-item" data-id="${safeEscapeIncome(inc.id)}" class="btn-ghost btn-edit-soft tx-action-btn" title="Edit"><i class="fa-solid fa-pen"></i></button>
                                <button type="button" data-income-action="delete-item" data-id="${safeEscapeIncome(inc.id)}" class="btn-ghost btn-danger-soft tx-action-btn" title="Hapus"><i class="fa-solid fa-trash"></i></button>
                            </div>
                        </div>`;
                }).join('');
            }
        }

        renderRiwayatAlokasi();
        renderDropdownSumberPocketBudget();
        if (typeof window.muatDropdownDompet === 'function') await window.muatDropdownDompet();
    } catch (err) {
        console.error('Gagal memuat data pemasukan:', err);
    }
}
window.muatDataPemasukan = muatDataPemasukan;

function initIncomeEvents() {
    renderKerangkaPemasukan();
    document.getElementById('btnTambahPocketMasuk')?.addEventListener('click', tambahPocketPemasukanBaru);

    document.addEventListener('click', (e) => {
        const target = e.target.closest('[data-income-action]');
        if (!target) return;
        const action = target.dataset.incomeAction;
        const id = target.dataset.id;
        if (action === 'new-pocket') tambahPocketPemasukanBaru();
        else if (action === 'delete-pocket' && id) hapusPocketPemasukan(id, target.dataset.name || 'Pos', target);
        else if (action === 'edit-item' && id) bukaEditPemasukan(id);
        else if (action === 'delete-item' && id) hapusItemPemasukan(id, target);
    });

    // Form Catat Pemasukan di Modal Catat
    document.getElementById('formPemasukan')?.addEventListener('submit', async (e) => {
        e.preventDefault();
        const submitBtn = document.getElementById('btnSubmitIncome');
        const amount = safeFloat(document.getElementById('incomeNominal')?.value);
        const pocketName = document.getElementById('incomePocketSelect')?.value;
        const assetId = document.getElementById('incomeDompetSelect')?.value || null;
        const incomeDate = document.getElementById('incomeTanggal')?.value || getTanggalHariIni();
        const notes = document.getElementById('incomeCatatan')?.value?.trim() || '';

        if (!amount || amount <= 0) return showToast('Nominal pemasukan harus lebih dari Rp 0.', 'warning');
        if (!pocketName) return showToast('Pilih pos pemasukan terlebih dahulu (atau buat baru di tab Budget).', 'warning');

        const sig = `${amount}|${pocketName}|${incomeDate}|${assetId || ''}|${notes}`;
        const reqKey = typeof window.getStickyRequestKey === 'function'
            ? window.getStickyRequestKey('inc', sig)
            : generateRequestKey('inc');

        await runWithLock('create-income', submitBtn, async () => {
            try {
                await getCurrentUserId();
                const { error } = await supabaseClient.rpc('rpc_create_income', {
                    p_amount: amount,
                    p_pocket_name: pocketName,
                    p_income_date: incomeDate,
                    p_asset_id: assetId || null,
                    p_notes: notes,
                    p_request_key: reqKey
                });
                if (error) throw error;

                if (typeof window.clearStickyRequestKey === 'function') window.clearStickyRequestKey('inc');
                document.getElementById('incomeNominal').value = '';
                document.getElementById('incomeCatatan').value = '';
                document.getElementById('incomeTanggal').value = getTanggalHariIni();
                const modal = document.getElementById('modalCatatTransaksi');
                if (modal) modal.style.display = 'none';

                showToast(`Pemasukan Rp ${amount.toLocaleString('id-ID')} masuk ke "${pocketName}"!`, 'success');
                await muatDataPemasukan();
                if (typeof window.syncSemuaTampilan === 'function') await window.syncSemuaTampilan();
            } catch (err) {
                showToast('Gagal menyimpan pemasukan: ' + err.message, 'error');
            }
        });
    });

    // Modal Edit Pemasukan
    document.getElementById('btnBatalEditIncome')?.addEventListener('click', () => {
        document.getElementById('modalEditPemasukan').style.display = 'none';
    });
    document.getElementById('modalEditPemasukan')?.addEventListener('click', (e) => {
        if (e.target.id === 'modalEditPemasukan') e.target.style.display = 'none';
    });

    document.getElementById('formEditPemasukan')?.addEventListener('submit', async (e) => {
        e.preventDefault();
        const submitBtn = document.getElementById('btnSubmitEditIncome');
        const incomeId = document.getElementById('editIncomeId').value;
        const amount = safeFloat(document.getElementById('editIncomeNominal').value);
        const pocketName = document.getElementById('editIncomePocket').value;
        const assetId = document.getElementById('editIncomeDompet').value || null;
        const incomeDate = document.getElementById('editIncomeTanggal').value;
        const notes = document.getElementById('editIncomeCatatan').value.trim();

        if (!amount || amount <= 0) return showToast('Nominal pemasukan harus lebih dari Rp 0.', 'warning');
        if (!pocketName) return showToast('Pilih pos pemasukan.', 'warning');

        await runWithLock(`edit-income-${incomeId}`, submitBtn, async () => {
            try {
                await getCurrentUserId();
                const { error } = await supabaseClient.rpc('rpc_update_income', {
                    p_income_id: incomeId,
                    p_amount: amount,
                    p_pocket_name: pocketName,
                    p_income_date: incomeDate,
                    p_asset_id: assetId,
                    p_notes: notes
                });
                if (error) throw error;

                document.getElementById('modalEditPemasukan').style.display = 'none';
                showToast('Perubahan pemasukan disimpan.', 'success');
                await muatDataPemasukan();
                if (typeof window.syncSemuaTampilan === 'function') await window.syncSemuaTampilan();
            } catch (err) {
                showToast('Gagal menyimpan perubahan: ' + err.message, 'error');
            }
        });
    });
}
window.initIncomeEvents = initIncomeEvents;
