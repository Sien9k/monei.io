// ============================================================================
// DOMPT — DEBTS.JS (MODUL HUTANG & PIUTANG + PEMBAYARAN SEBAGIAN)
// ============================================================================

let cachedDebtsList = [];
let cachedDebtPaymentsList = [];
let activeDebtFilter = 'aktif'; // 'aktif' | 'lunas'

function getWibTodayForDebts() {
    if (typeof window.getWibTodayStr === 'function') return window.getWibTodayStr();
    const now = new Date();
    const utcMs = now.getTime() + (now.getTimezoneOffset() * 60000);
    const wib = new Date(utcMs + (7 * 3600000));
    return `${wib.getFullYear()}-${String(wib.getMonth() + 1).padStart(2, '0')}-${String(wib.getDate()).padStart(2, '0')}`;
}

function getCachedDebts() {
    return cachedDebtsList;
}
window.getCachedDebts = getCachedDebts;

function renderDebtSummary() {
    const totalHutangEl = document.getElementById('summaryTotalHutang');
    const totalPiutangEl = document.getElementById('summaryTotalPiutang');

    const totalHutang = cachedDebtsList
        .filter(d => d.direction === 'hutang' && safeFloat(d.remaining) > 0)
        .reduce((s, d) => s + safeFloat(d.remaining), 0);

    const totalPiutang = cachedDebtsList
        .filter(d => d.direction === 'piutang' && safeFloat(d.remaining) > 0)
        .reduce((s, d) => s + safeFloat(d.remaining), 0);

    if (totalHutangEl) totalHutangEl.textContent = `Rp ${totalHutang.toLocaleString('id-ID')}`;
    if (totalPiutangEl) totalPiutangEl.textContent = `Rp ${totalPiutang.toLocaleString('id-ID')}`;
}

function renderListDebts() {
    const container = document.getElementById('listDebtsContainer');
    if (!container) return;

    renderDebtSummary();

    const todayStr = getWibTodayForDebts();
    const filtered = cachedDebtsList.filter(d => {
        const rem = safeFloat(d.remaining);
        return activeDebtFilter === 'lunas' ? rem <= 0 : rem > 0;
    });

    if (filtered.length === 0) {
        container.innerHTML = `
            <div class="card-box" style="text-align:center; padding:24px 16px;">
                <div style="font-size:0.875rem; font-weight:700;">
                    ${activeDebtFilter === 'lunas' ? 'Belum ada catatan yang lunas' : 'Tidak ada hutang atau piutang aktif'}
                </div>
                <div style="font-size:0.75rem; color:var(--text-secondary); margin-top:4px;">
                    ${activeDebtFilter === 'lunas' ? 'Catatan yang sudah dibayar penuh akan muncul di sini.' : 'Klik tombol "+ Catat Hutang/Piutang" untuk menambahkan.'}
                </div>
            </div>
        `;
        return;
    }

    container.innerHTML = filtered.map(d => {
        const isHutang = d.direction === 'hutang';
        const total = safeFloat(d.total);
        const rem = safeFloat(d.remaining);
        const paid = Math.max(0, total - rem);
        const pct = total > 0 ? Math.min(100, Math.round((paid / total) * 100)) : 100;
        const isLunas = rem <= 0;

        let dueBadge = '';
        if (d.due_date && !isLunas) {
            const dueStr = String(d.due_date).substring(0, 10);
            const isOverdue = dueStr < todayStr;
            const badgeColor = isOverdue ? 'var(--semantic-red)' : 'var(--text-secondary)';
            const badgeBg = isOverdue ? 'var(--semantic-red-soft)' : 'var(--surface-muted)';
            dueBadge = `<span style="display:inline-flex; align-items:center; gap:4px; padding:2px 8px; border-radius:99px; font-size:0.7rem; font-weight:700; background:${badgeBg}; color:${badgeColor};">
                <i class="fa-regular fa-calendar"></i> ${isOverdue ? 'Lewat tempo' : 'Tempo'}: ${dueStr}
            </span>`;
        }

        const actionBtn = isLunas
            ? `<span style="font-size:0.75rem; font-weight:700; color:var(--semantic-green); background:var(--semantic-green-soft); padding:4px 10px; border-radius:99px;">Lunas</span>`
            : `<button type="button" class="btn-primary" style="width:auto; min-height:44px; padding:0 14px;" data-debt-action="pay" data-id="${escapeHtml(d.id)}">
                   ${isHutang ? 'Bayar' : 'Terima'}
               </button>`;

        return `
            <div class="card-box" style="display:flex; flex-direction:column; gap:10px;">
                <div style="display:flex; justify-content:space-between; align-items:flex-start; gap:10px;">
                    <div style="min-width:0; flex:1;">
                        <div style="display:flex; align-items:center; gap:6px; flex-wrap:wrap; margin-bottom:4px;">
                            <span style="font-size:0.7rem; font-weight:800; text-transform:uppercase; padding:2px 8px; border-radius:99px; background:${isHutang ? 'var(--semantic-red-soft)' : 'var(--semantic-green-soft)'}; color:${isHutang ? 'var(--semantic-red)' : 'var(--semantic-green)'};">
                                ${isHutang ? 'Hutang Saya' : 'Piutang (Orang Lain)'}
                            </span>
                            ${dueBadge}
                        </div>
                        <div style="font-size:0.9375rem; font-weight:800; color:var(--text-primary);">${escapeHtml(d.name)}</div>
                        <div style="font-size:0.8125rem; font-weight:700; color:${isHutang ? 'var(--semantic-red)' : 'var(--semantic-green)'}; margin-top:2px; font-variant-numeric:tabular-nums;">
                            Sisa: Rp ${rem.toLocaleString('id-ID')} <span style="font-size:0.75rem; font-weight:500; color:var(--text-secondary);">/ Rp ${total.toLocaleString('id-ID')}</span>
                        </div>
                    </div>
                    <div style="display:flex; align-items:center; gap:6px;">
                        ${actionBtn}
                        <button type="button" class="btn-ghost btn-danger-soft" style="width:44px; padding:0;" data-debt-action="delete" data-id="${escapeHtml(d.id)}" data-name="${escapeHtml(d.name)}" title="Hapus">
                            <i class="fa-solid fa-trash"></i>
                        </button>
                    </div>
                </div>
                <div>
                    <div class="progress-track" style="margin:0 0 4px;">
                        <div class="progress-fill" style="width:${pct}%; background:${isHutang ? 'var(--semantic-amber)' : 'var(--semantic-green)'};"></div>
                    </div>
                    <div style="display:flex; justify-content:space-between; font-size:0.72rem; color:var(--text-secondary);">
                        <span>Terbayar: Rp ${paid.toLocaleString('id-ID')}</span>
                        <span>${pct}%</span>
                    </div>
                </div>
            </div>
        `;
    }).join('');
}

function renderRiwayatPembayaranHutang() {
    const container = document.getElementById('listDebtPaymentsContainer');
    const badge = document.getElementById('badgeCountDebtPayments');
    if (badge) badge.textContent = `(${cachedDebtPaymentsList.length})`;
    if (!container) return;

    if (cachedDebtPaymentsList.length === 0) {
        container.innerHTML = `<p style="font-size:0.75rem; color:var(--text-secondary); text-align:center; padding:8px 0;">Belum ada riwayat cicilan / pelunasan.</p>`;
        return;
    }

    const pockets = typeof window.getCachedPockets === 'function' ? window.getCachedPockets() : [];
    container.innerHTML = cachedDebtPaymentsList.map(pay => {
        const debtObj = cachedDebtsList.find(d => String(d.id) === String(pay.debt_id));
        const pocketObj = pockets.find(p => String(p.id) === String(pay.asset_id));
        const debtName = escapeHtml(debtObj?.name || 'Hutang/Piutang');
        const pocketName = escapeHtml(pocketObj?.name || 'Kantong');
        const isHutang = debtObj?.direction === 'hutang';

        return `
            <div style="display:flex; justify-content:space-between; align-items:center; padding:10px 12px; border-radius:12px; background:var(--surface-muted);">
                <div>
                    <div style="font-size:0.8125rem; font-weight:700;">${debtName}</div>
                    <div style="font-size:0.75rem; color:var(--text-secondary);">${pocketName} • ${String(pay.paid_on).substring(0, 10)}</div>
                </div>
                <strong style="font-size:0.8125rem; color:${isHutang ? 'var(--semantic-red)' : 'var(--semantic-green)'};">
                    ${isHutang ? '-' : '+'}Rp ${safeFloat(pay.amount).toLocaleString('id-ID')}
                </strong>
            </div>
        `;
    }).join('');
}

function bukaModalPayDebt(debtId) {
    const debt = cachedDebtsList.find(d => String(d.id) === String(debtId));
    const modal = document.getElementById('modalPayDebt');
    const pocketSel = document.getElementById('payDebtAssetSelect');
    if (!debt || !modal || !pocketSel) return;

    const isHutang = debt.direction === 'hutang';
    document.getElementById('payDebtId').value = debt.id;
    document.getElementById('modalPayDebtTitle').textContent = isHutang
        ? `Bayar Hutang: ${debt.name}`
        : `Terima Piutang: ${debt.name}`;
    document.getElementById('payDebtAssetLabel').textContent = isHutang
        ? 'Ambil Dana Dari Kantong'
        : 'Masukkan Dana Ke Kantong';
    document.getElementById('payDebtRemainingHint').textContent = `Sisa saat ini: Rp ${safeFloat(debt.remaining).toLocaleString('id-ID')}`;

    const pockets = typeof window.getCachedPockets === 'function' ? window.getCachedPockets() : [];
    let html = '<option value="">-- Pilih Kantong --</option>';
    pockets.forEach(p => {
        const bal = typeof window.getEffectiveAssetBalance === 'function' ? window.getEffectiveAssetBalance(p) : safeFloat(p.balance);
        html += `<option value="${escapeHtml(p.id)}">${escapeHtml(p.name)} (Rp ${bal.toLocaleString('id-ID')})</option>`;
    });
    pocketSel.innerHTML = html;
    if (typeof window.syncGlassSelect === 'function') window.syncGlassSelect(pocketSel);

    const amtInput = document.getElementById('payDebtAmount');
    amtInput.value = String(safeFloat(debt.remaining)).replace('.', ',');
    if (typeof window.formatRupiahRealtime === 'function') window.formatRupiahRealtime(amtInput);

    modal.style.display = 'flex';
}

async function muatDataHutang() {
    try {
        const userId = await getCurrentUserId();
        const [debtsRes, payRes] = await Promise.all([
            supabaseClient.from('debts').select('*').eq('user_id', userId).order('created_at', { ascending: false }),
            supabaseClient.from('debt_payments').select('*').eq('user_id', userId).order('paid_on', { ascending: false }).order('created_at', { ascending: false }).limit(25)
        ]);
        if (debtsRes.error) throw debtsRes.error;
        if (payRes.error) throw payRes.error;

        cachedDebtsList = debtsRes.data || [];
        cachedDebtPaymentsList = payRes.data || [];

        renderListDebts();
        renderRiwayatPembayaranHutang();
    } catch (err) {
        console.error('Gagal memuat data hutang:', err);
    }
}
window.muatDataHutang = muatDataHutang;

function initDebtEvents() {
    document.getElementById('btnOpenModalTambahDebt')?.addEventListener('click', () => {
        document.getElementById('formTambahDebt')?.reset();
        const dirSel = document.getElementById('debtDirection');
        if (dirSel && typeof window.syncGlassSelect === 'function') window.syncGlassSelect(dirSel);
        document.getElementById('modalTambahDebt').style.display = 'flex';
    });

    document.getElementById('btnTutupModalTambahDebt')?.addEventListener('click', () => {
        document.getElementById('modalTambahDebt').style.display = 'none';
    });

    document.getElementById('btnTutupModalPayDebt')?.addEventListener('click', () => {
        document.getElementById('modalPayDebt').style.display = 'none';
    });

    document.getElementById('debtFilterChips')?.addEventListener('click', (e) => {
        const btn = e.target.closest('button[data-debt-filter]');
        if (!btn) return;
        activeDebtFilter = btn.dataset.debtFilter;
        document.querySelectorAll('#debtFilterChips .pill-btn').forEach(b => b.classList.toggle('active', b === btn));
        renderListDebts();
    });

    // Simpan Hutang / Piutang Baru
    document.getElementById('formTambahDebt')?.addEventListener('submit', async (e) => {
        e.preventDefault();
        const submitBtn = document.getElementById('btnSubmitDebt');
        const direction = document.getElementById('debtDirection').value;
        const name = document.getElementById('debtName').value.trim();
        const total = safeFloat(document.getElementById('debtTotal').value);
        const dueDate = document.getElementById('debtDueDate').value || null;

        if (!name) return showToast('Nama pihak / keterangan wajib diisi.', 'warning');
        if (total <= 0) return showToast('Nominal harus lebih dari Rp 0.', 'warning');

        await runWithLock('create-debt', submitBtn, async () => {
            try {
                const userId = await getCurrentUserId();
                const { error } = await supabaseClient.from('debts').insert([{
                    user_id: userId,
                    name,
                    direction,
                    total,
                    remaining: total,
                    due_date: dueDate
                }]);
                if (error) throw error;

                document.getElementById('modalTambahDebt').style.display = 'none';
                showToast(`${direction === 'hutang' ? 'Hutang' : 'Piutang'} berhasil dicatat.`, 'success');
                await muatDataHutang();
                if (typeof window.updateDashboardBalance === 'function') await window.updateDashboardBalance();
            } catch (err) {
                showToast('Gagal menyimpan: ' + err.message, 'error');
            }
        });
    });

    // Aksi pada kartu Hutang/Piutang (Bayar/Terima & Hapus)
    document.getElementById('listDebtsContainer')?.addEventListener('click', async (e) => {
        const btn = e.target.closest('button[data-debt-action]');
        if (!btn) return;
        const action = btn.dataset.debtAction;
        const id = btn.dataset.id;

        if (action === 'pay') {
            bukaModalPayDebt(id);
        } else if (action === 'delete') {
            if (!await showConfirmDialog(`Hapus catatan "${btn.dataset.name}"?`, 'Hapus Catatan', 'Hapus')) return;
            await runWithLock(`delete-debt-${id}`, btn, async () => {
                try {
                    const userId = await getCurrentUserId();
                    const { error } = await supabaseClient.from('debts').delete().eq('id', id).eq('user_id', userId);
                    if (error) throw error;
                    showToast('Catatan dihapus.', 'success');
                    await muatDataHutang();
                    if (typeof window.updateDashboardBalance === 'function') await window.updateDashboardBalance();
                } catch (err) {
                    showToast('Gagal menghapus: ' + err.message, 'error');
                }
            });
        }
    });

    // Submit Bayar Hutang / Terima Piutang (rpc_pay_debt)
    document.getElementById('formPayDebt')?.addEventListener('submit', async (e) => {
        e.preventDefault();
        const submitBtn = document.getElementById('btnSubmitPayDebt');
        const debtId = document.getElementById('payDebtId').value;
        const assetId = document.getElementById('payDebtAssetSelect').value;
        const amount = safeFloat(document.getElementById('payDebtAmount').value);

        const debt = cachedDebtsList.find(d => String(d.id) === String(debtId));
        if (!debt) return showToast('Data tidak ditemukan.', 'error');
        if (!assetId) return showToast('Pilih kantong terlebih dahulu.', 'warning');
        if (amount <= 0 || amount > safeFloat(debt.remaining)) {
            return showToast(`Nominal harus antara Rp 1 s/d Rp ${safeFloat(debt.remaining).toLocaleString('id-ID')}.`, 'warning');
        }

        const sig = `${debtId}|${assetId}|${amount}|${debt.remaining}`;
        const reqKey = getStickyRequestKey('debtpay', sig);

        await runWithLock('pay-debt', submitBtn, async () => {
            try {
                await getCurrentUserId();
                const { error } = await supabaseClient.rpc('rpc_pay_debt', {
                    p_debt_id: debtId,
                    p_asset_id: assetId,
                    p_amount: amount,
                    p_request_key: reqKey
                });
                if (error) throw error;

                clearStickyRequestKey('debtpay');
                document.getElementById('modalPayDebt').style.display = 'none';
                showToast(
                    debt.direction === 'hutang'
                        ? `Pembayaran hutang Rp ${amount.toLocaleString('id-ID')} berhasil!`
                        : `Penerimaan piutang Rp ${amount.toLocaleString('id-ID')} berhasil!`,
                    'success'
                );

                await muatDataHutang();
                if (typeof window.syncSemuaTampilan === 'function') await window.syncSemuaTampilan();
            } catch (err) {
                showToast('Gagal memproses: ' + err.message, 'error');
            }
        });
    });
}
window.initDebtEvents = initDebtEvents;