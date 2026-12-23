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

const namaBulan = (ym) => ym ? new Date(`${ym}-01T00:00:00`).toLocaleDateString('id-ID', { month: 'long', year: 'numeric' }) : 'Tanpa tanggal';
const rpHutang = (n) => `Rp\u00a0${n.toLocaleString('id-ID')}`;

// Tagihan per bulan untuk sekumpulan hutang
function jadwalGabungan(list) {
    const perBulan = new Map();
    list.forEach(d => jadwalCicilan(d).forEach(c => {
        const ym = c.jatuhTempo.slice(0, 7);
        perBulan.set(ym, (perBulan.get(ym) || 0) + c.sisa);
    }));
    return [...perBulan.entries()].sort(([a], [b]) => a.localeCompare(b));
}

async function simpanHutang(prefix, form) {
    const val = (n) => document.getElementById(prefix + n).value.trim();
    const direction = val('Direction'), platform = val('Platform'), name = val('Name');
    const total = safeFloat(val('Total'));
    const tenor = parseInt(val('Tenor'), 10);
    const mulai = val('Start');
    if (!platform || !name) return showToast('Platform dan keterangan wajib diisi.', 'warning');
    if (total <= 0) return showToast('Nominal harus lebih dari Rp\u00a00.', 'warning');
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

    if (totalHutangEl) totalHutangEl.textContent = `Rp\u00a0${totalHutang.toLocaleString('id-ID')}`;
    if (totalPiutangEl) totalPiutangEl.textContent = `Rp\u00a0${totalPiutang.toLocaleString('id-ID')}`;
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
                    ${activeDebtFilter === 'lunas' ? 'Catatan yang sudah dibayar penuh akan muncul di sini.' : 'Klik tombol "+ Catat" untuk menambahkan.'}
                </div>
            </div>
        `;
        return;
    }

    // satu baris per platform (hutang dan piutang dipisah)
    const groups = new Map();
    filtered.forEach(d => {
        const nama = (d.platform || d.name).trim();
        const key = `${d.direction}|${nama.toLowerCase()}`;
        if (!groups.has(key)) groups.set(key, { nama, isHutang: d.direction === 'hutang', list: [] });
        groups.get(key).list.push(d);
    });
    const lunasView = activeDebtFilter === 'lunas';

    container.innerHTML = [...groups.values()].map(g => {
        const nilai = g.list.reduce((s, d) => s + safeFloat(lunasView ? d.total : d.remaining), 0);
        const jadwal = lunasView ? [] : jadwalGabungan(g.list);
        const dekat = jadwal[0];
        const telat = dekat && g.list.some(d => (jadwalCicilan(d)[0]?.jatuhTempo || '9999') < todayStr);
        const info = lunasView ? 'Lunas' : dekat ? `${telat ? 'Lewat tempo' : namaBulan(dekat[0])}: ${rpHutang(dekat[1])}` : '';

        const items = g.list.map(d => {
            const tempo = jadwalCicilan(d)[0]?.jatuhTempo;
            return `
                <div class="debt-item">
                    <div style="min-width:0; flex:1;">
                        <div style="font-size:0.8125rem; font-weight:700;">${escapeHtml(d.name)}</div>
                        <div class="asset-pocket-note">Sisa ${rpHutang(safeFloat(d.remaining))} dari ${rpHutang(safeFloat(d.total))}${d.tenor_bulan ? ` • ${d.tenor_bulan} bln` : ''}${tempo ? ` • tempo ${tglPendek(tempo)}` : ''}</div>
                    </div>
                    ${lunasView ? '' : `<button type="button" class="btn-ghost" data-debt-action="pay" data-id="${escapeHtml(d.id)}">${g.isHutang ? 'Bayar' : 'Terima'}</button>`}
                    <button type="button" class="btn-ghost btn-danger-soft asset-icon-btn" data-debt-action="delete" data-id="${escapeHtml(d.id)}" data-name="${escapeHtml(d.name)}" title="Hapus"><i class="fa-solid fa-trash"></i></button>
                </div>`;
        }).join('');

        return `
            <details class="clean-accordion debt-row">
                <summary>
                    <span class="asset-icon-badge">${artImg(g.isHutang ? 'tagihan' : 'cash')}</span>
                    <span class="debt-row-text">
                        <span class="asset-pocket-name">${escapeHtml(g.nama)}</span>
                        <span class="asset-pocket-note">${g.isHutang ? 'Hutang' : 'Piutang'}${info ? ' • ' + info : ''}</span>
                    </span>
                    <strong class="debt-row-total">${rpHutang(nilai)}</strong>
                </summary>
                <div class="accordion-content">
                    ${items}
                    ${jadwal.length > 1 ? `<div class="asset-pocket-note" style="margin-top:10px; font-weight:700;">Jadwal tagihan</div>`
                        + jadwal.map(([ym, v]) => `<div class="detail-line"><span>${namaBulan(ym)}</span><span>${rpHutang(v)}</span></div>`).join('') : ''}
                </div>
            </details>`;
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
                    <div style="font-size:0.75rem; color:var(--text-secondary);">${pocketName} • ${tglPendek(pay.paid_on)}</div>
                </div>
                <strong style="font-size:0.8125rem; color:${isHutang ? 'var(--semantic-red)' : 'var(--accent-primary)'};">
                    ${isHutang ? '-' : '+'}Rp\u00a0${safeFloat(pay.amount).toLocaleString('id-ID')}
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
    document.getElementById('payDebtRemainingHint').textContent = `Sisa saat ini: Rp\u00a0${safeFloat(debt.remaining).toLocaleString('id-ID')}`;

    const pockets = typeof window.getCachedPockets === 'function' ? window.getCachedPockets() : [];
    let html = '<option value="">-- Pilih Dompet --</option>';
    pockets.filter(p => p.grup !== 'aset').forEach(p => {
        const bal = typeof window.getEffectiveAssetBalance === 'function' ? window.getEffectiveAssetBalance(p) : safeFloat(p.balance);
        html += `<option value="${escapeHtml(p.id)}">${escapeHtml(p.name)} (Rp\u00a0${bal.toLocaleString('id-ID')})</option>`;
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

        document.getElementById('daftarPlatform').innerHTML = [...new Set(cachedDebtsList.map(d => d.platform).filter(Boolean))]
            .map(n => `<option value="${escapeHtml(n)}"></option>`).join('');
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
            return showToast(`Nominal harus antara Rp\u00a01 s/d Rp\u00a0${safeFloat(debt.remaining).toLocaleString('id-ID')}.`, 'warning');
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
                        ? `Pembayaran hutang Rp\u00a0${amount.toLocaleString('id-ID')} berhasil!`
                        : `Penerimaan piutang Rp\u00a0${amount.toLocaleString('id-ID')} berhasil!`,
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
