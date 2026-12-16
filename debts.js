// ============================================================================
// DOMPT — DEBTS.JS (MODUL HUTANG & PIUTANG + PEMBAYARAN SEBAGIAN)
// ============================================================================

let cachedDebtsList = [];
let cachedDebtPaymentsList = [];
let activeDebtFilter = 'aktif';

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

// Jadwal cicilan satu hutang. Yang sudah dibayar menutup cicilan paling awal.
function jadwalCicilan(d) {
    const total = safeFloat(d.total);
    let dibayar = total - safeFloat(d.remaining);
    const tenor = Number(d.tenor_bulan) || 1;
    const mulai = d.tanggal_mulai ? String(d.tanggal_mulai).slice(0, 10) : null;
    const perBulan = Math.ceil(total / tenor);
    const hasil = [];
    let belumDialokasi = total;
    for (let k = 1; k <= tenor; k++) {
        const nominal = Math.min(perBulan, belumDialokasi);
        belumDialokasi -= nominal;
        const lunas = Math.min(nominal, dibayar);
        dibayar -= lunas;
        const jatuhTempo = mulai ? tambahBulan(mulai, k) : (d.due_date ? String(d.due_date).slice(0, 10) : '');
        if (nominal - lunas > 0) hasil.push({ jatuhTempo, sisa: nominal - lunas, ke: k, tenor });
    }
    return hasil;
}

// Gabungan tagihan per bulan untuk hutang di platform yang sama
function renderTagihanPlatform() {
    const wrap = document.getElementById('listTagihanPlatform');
    const groups = new Map();
    cachedDebtsList.filter(d => d.direction === 'hutang' && safeFloat(d.remaining) > 0 && d.platform).forEach(d => {
        const key = d.platform.trim().toLowerCase();
        if (!groups.has(key)) groups.set(key, { nama: d.platform.trim(), list: [] });
        groups.get(key).list.push(d);
    });
    document.getElementById('daftarPlatform').innerHTML =
        [...new Set(cachedDebtsList.map(d => d.platform).filter(Boolean))].map(p => `<option value="${escapeHtml(p)}">`).join('');
    wrap.style.display = activeDebtFilter === 'aktif' ? 'flex' : 'none';

    const bulanIni = getTanggalHariIni().slice(0, 7);
    const namaBulan = (ym) => ym ? new Date(`${ym}-01T00:00:00`).toLocaleDateString('id-ID', { month: 'long', year: 'numeric' }) : 'Tanpa tanggal';
    wrap.innerHTML = [...groups.values()].map(g => {
        const perBulan = new Map();
        g.list.forEach(d => jadwalCicilan(d).forEach(c => {
            const ym = c.jatuhTempo.slice(0, 7);
            if (!perBulan.has(ym)) perBulan.set(ym, []);
            perBulan.get(ym).push({ ...c, nama: d.name });
        }));
        const bulan = [...perBulan.keys()].sort();
        const sum = (arr) => arr.reduce((a, c) => a + c.sisa, 0);
        const sekarang = bulan.filter(ym => ym && ym <= bulanIni).reduce((a, ym) => a + sum(perBulan.get(ym)), 0);
        const berikut = bulan.find(ym => ym > bulanIni) || bulan[0];
        const judul = sekarang > 0 ? 'Tagihan s/d bulan ini' : `Tagihan ${namaBulan(berikut)}`;
        const nilai = sekarang > 0 ? sekarang : sum(perBulan.get(berikut) || []);
        return `
            <details class="clean-accordion">
                <summary>
                    <span>${escapeHtml(g.nama)} <small style="color:var(--text-secondary);">(${g.list.length} hutang)</small><br>
                    <small style="color:var(--text-secondary);">${judul}</small></span>
                    <strong style="color:var(--semantic-red);">Rp ${nilai.toLocaleString('id-ID')}</strong>
                </summary>
                <div class="accordion-content">
                    ${bulan.map(ym => `
                        <div class="detail-line"><b>${namaBulan(ym)}</b><b>Rp ${sum(perBulan.get(ym)).toLocaleString('id-ID')}</b></div>
                        ${perBulan.get(ym).map(c => `<div class="detail-line"><span>${escapeHtml(c.nama)} (${c.ke}/${c.tenor})</span><span>Rp ${c.sisa.toLocaleString('id-ID')}</span></div>`).join('')}
                    `).join('')}
                </div>
            </details>`;
    }).join('');
}

async function simpanHutang(prefix, form) {
    const val = (n) => document.getElementById(prefix + n).value.trim();
    const direction = val('Direction'), platform = val('Platform'), name = val('Name');
    const total = safeFloat(val('Total'));
    const tenor = parseInt(val('Tenor'), 10);
    const mulai = val('Start');
    if (!platform || !name) return showToast('Platform dan keterangan wajib diisi.', 'warning');
    if (total <= 0) return showToast('Nominal harus lebih dari Rp 0.', 'warning');
    if (!(tenor >= 1 && tenor <= 360) || !mulai) return showToast('Isi tempo (1-360 bulan) dan tanggal mulai.', 'warning');

    await runWithLock('create-debt', form.querySelector('[type="submit"]'), async () => {
        try {
            const userId = await getCurrentUserId();
            const { error } = await supabaseClient.from('debts').insert([{
                user_id: userId, name, platform, direction, total, remaining: total,
                tenor_bulan: tenor, tanggal_mulai: mulai, due_date: tambahBulan(mulai, tenor)
            }]);
            if (error) throw error;
            form.reset();
            form.closest('.jago-modal-backdrop').style.display = 'none';
            showToast(`${direction === 'hutang' ? 'Hutang' : 'Piutang'} berhasil dicatat.`, 'success');
            await syncSemuaTampilan();
        } catch (err) {
            showToast('Gagal menyimpan: ' + err.message, 'error');
        }
    });
}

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
    renderTagihanPlatform();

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
                    ${activeDebtFilter === 'lunas' ? 'Catatan yang sudah dibayar penuh akan muncul di sini.' : 'Klik tombol "+ Catat" untuk menambahkan.'}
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
            const dueStr = jadwalCicilan(d)[0]?.jatuhTempo || String(d.due_date).substring(0, 10);
            const isOverdue = dueStr < todayStr;
            const badgeColor = isOverdue ? 'var(--semantic-red)' : 'var(--text-secondary)';
            const badgeBg = isOverdue ? 'var(--semantic-red-soft)' : 'var(--surface-muted)';
            dueBadge = `<span style="display:inline-flex; align-items:center; gap:4px; padding:2px 8px; border-radius:99px; font-size:0.7rem; font-weight:700; background:${badgeBg}; color:${badgeColor};">
                <i class="fa-regular fa-calendar"></i> ${isOverdue ? 'Lewat tempo' : 'Tempo'}: ${dueStr}
            </span>`;
        }

        const actionBtn = isLunas
            ? `<span style="font-size:0.75rem; font-weight:700; color:var(--accent-primary); background:var(--tint-soft); padding:4px 10px; border-radius:99px;">Lunas</span>`
            : `<button type="button" class="btn-primary" style="width:auto; min-height:44px; padding:0 14px;" data-debt-action="pay" data-id="${escapeHtml(d.id)}">
                   ${isHutang ? 'Bayar' : 'Terima'}
               </button>`;

        return `
            <div class="card-box" style="display:flex; flex-direction:column; gap:10px;">
                <div style="display:flex; justify-content:space-between; align-items:flex-start; gap:10px;">
                    <div style="min-width:0; flex:1;">
                        <div style="display:flex; align-items:center; gap:6px; flex-wrap:wrap; margin-bottom:4px;">
                            <span style="font-size:0.7rem; font-weight:800; text-transform:uppercase; padding:2px 8px; border-radius:99px; background:${isHutang ? 'var(--semantic-red-soft)' : 'var(--tint-soft)'}; color:${isHutang ? 'var(--semantic-red)' : 'var(--accent-primary)'};">
                                ${isHutang ? 'Hutang Saya' : 'Piutang'}
                            </span>
                            ${dueBadge}
                        </div>
                        <div style="font-size:0.9375rem; font-weight:800; color:var(--text-primary);">${escapeHtml(d.name)}</div>
                        <div style="font-size:0.75rem; color:var(--text-secondary);">${escapeHtml(d.platform || 'Tanpa platform')}${d.tenor_bulan ? ` • ${d.tenor_bulan} bln • Rp ${Math.ceil(total / d.tenor_bulan).toLocaleString('id-ID')}/bln` : ''}</div>
                        <div style="font-size:0.8125rem; font-weight:700; color:${isHutang ? 'var(--semantic-red)' : 'var(--accent-primary)'}; margin-top:2px; font-variant-numeric:tabular-nums;">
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
                        <div class="progress-fill" style="width:${pct}%; background:${isHutang ? 'var(--semantic-amber)' : 'var(--accent-primary)'};"></div>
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
                <strong style="font-size:0.8125rem; color:${isHutang ? 'var(--semantic-red)' : 'var(--accent-primary)'};">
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
        ? 'Ambil Dana Dari Dompet'
        : 'Masukkan Dana Ke Dompet';
    document.getElementById('payDebtRemainingHint').textContent = `Sisa saat ini: Rp ${safeFloat(debt.remaining).toLocaleString('id-ID')}`;

    const pockets = typeof window.getCachedPockets === 'function' ? window.getCachedPockets() : [];
    let html = '<option value="">-- Pilih Dompet --</option>';
    pockets.filter(p => p.grup !== 'aset').forEach(p => {
        const bal = typeof window.getEffectiveAssetBalance === 'function' ? window.getEffectiveAssetBalance(p) : safeFloat(p.balance);
        html += `<option value="${escapeHtml(p.id)}">${escapeHtml(p.name)} (Rp ${bal.toLocaleString('id-ID')})</option>`;
    });
    pocketSel.innerHTML = html;

    const amtInput = document.getElementById('payDebtAmount');
    amtInput.value = Math.floor(jadwalCicilan(debt)[0]?.sisa || safeFloat(debt.remaining)).toLocaleString('id-ID');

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
        document.getElementById('formTambahDebt').reset();
        document.getElementById('debtStart').value = getTanggalHariIni();
        document.getElementById('modalTambahDebt').style.display = 'flex';
    });

    [['debt', 'formTambahDebt'], ['cdebt', 'formCatatHutang']].forEach(([prefix, id]) => {
        document.getElementById(id).addEventListener('submit', (e) => {
            e.preventDefault();
            simpanHutang(prefix, e.target);
        });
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
                    if (typeof window.syncSemuaTampilan === 'function') await window.syncSemuaTampilan();
                } catch (err) {
                    showToast('Gagal menghapus: ' + err.message, 'error');
                }
            });
        }
    });

    document.getElementById('formPayDebt')?.addEventListener('submit', async (e) => {
        e.preventDefault();
        const submitBtn = document.getElementById('btnSubmitPayDebt');
        const debtId = document.getElementById('payDebtId').value;
        const assetId = document.getElementById('payDebtAssetSelect').value;
        const amount = safeFloat(document.getElementById('payDebtAmount').value);

        const debt = cachedDebtsList.find(d => String(d.id) === String(debtId));
        if (!debt) return showToast('Data tidak ditemukan.', 'error');
        if (!assetId) return showToast('Pilih dompet terlebih dahulu.', 'warning');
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

                if (typeof window.syncSemuaTampilan === 'function') await window.syncSemuaTampilan();
            } catch (err) {
                showToast('Gagal memproses: ' + err.message, 'error');
            }
        });
    });
}
window.initDebtEvents = initDebtEvents;
