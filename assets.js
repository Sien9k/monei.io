// ============================================================================
// DOMPT — ASSETS.JS (DOMPET, ASET, BUDGET BERJANGKA, IKON & GAMBAR)
// ============================================================================

let cachedAssetsList = [];
let cachedTransfersList = [];
let cachedFixedAssetsList = [];
let cachedBudgetTxs = [];
let activeAssetFilter = 'semua'; // 'semua' | 'dompet' | 'aset'
let isAssetBalanceHidden = true;
let detailTarget = null;          // { type: 'pocket' | 'fixed', id }
let pendingImage = { pocket: null, fixed: null };

function getWibTodayStr() { return getTanggalHariIni(); }
window.getWibTodayStr = getWibTodayStr;

function fmtTanggal(d) {
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}
function tambahHari(str, n) {
    const [y, m, d] = str.split('-').map(Number);
    return fmtTanggal(new Date(y, m - 1, d + n));
}
// 31 Jan + 1 bulan = 28/29 Feb
function tambahBulan(str, n) {
    const [y, m, d] = str.split('-').map(Number);
    const last = new Date(y, m + n, 0).getDate();
    return fmtTanggal(new Date(y, m - 1 + n, Math.min(d, last)));
}
function selisihHari(a, b) { return Math.round((Date.parse(b) - Date.parse(a)) / 86400000); }
function tglPendek(s) {
    const [y, m, d] = String(s).slice(0, 10).split('-').map(Number);
    const bulan = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];
    return y ? `${d} ${bulan[m - 1]}` : '';
}
function rupiah(n) { return `Rp\u00a0${Math.round(n).toLocaleString('id-ID')}`; }

const isAset = (p) => p?.grup === 'aset';

function getEffectiveAssetBalance(asset) {
    const grams = safeFloat(asset?.gold_grams);
    const price = safeFloat(asset?.gold_price_per_gram);
    if (grams > 0 && price > 0) return Math.round(grams * price);
    return safeFloat(asset?.balance);
}
window.getEffectiveAssetBalance = getEffectiveAssetBalance;

function getCachedPockets() { return cachedAssetsList; }
window.getCachedPockets = getCachedPockets;

// Dompet punya budget bila periodenya (mulai & akhir) diisi. Nominal budget tidak disimpan.
const punyaBudget = (p) => !isAset(p) && !!(p?.bud_start && p?.bud_end);
window.punyaBudget = punyaBudget;

// Budget aktif: sisa = saldo dompet; total = sisa + terpakai.
// Uang masuk menambah saldo, jadi budget otomatis ikut naik sampai periode berakhir.
function infoBudget(p, txs) {
    const today = getTanggalHariIni();
    const start = String(p.bud_start || '').slice(0, 10);
    const end = String(p.bud_end || '').slice(0, 10);
    if (!punyaBudget(p) || today < start || today > end) return null;
    const spent = txs
        .filter(t => String(t.asset_id) === String(p.id))
        .filter(t => { const d = String(t.transaction_date).slice(0, 10); return d >= start && d <= end; })
        .reduce((s, t) => s + safeFloat(t.amount), 0);
    const remaining = Math.max(0, getEffectiveAssetBalance(p));
    return {
        amount: remaining + spent, spent, remaining, start, end,
        daysLeft: selisihHari(today, end) + 1,
        reserved: remaining
    };
}
window.infoBudget = infoBudget;

function visualHtml(item, fallbackIcon) {
    const img = String(item.image_url || '');
    if (img.startsWith('data:image/')) {
        return `<div class="asset-icon-badge"><img src="${escapeHtml(img)}" alt="" class="asset-img"></div>`;
    }
    return `<div class="asset-icon-badge">${artImg(artKey(item, fallbackIcon === 'fa-box-open' ? 'barang' : 'dompet'))}</div>`;
}

// Perkecil gambar jadi 128x128 agar ringan disimpan di database
function bacaGambar(file) {
    return new Promise((resolve, reject) => {
        const url = URL.createObjectURL(file);
        const img = new Image();
        img.onload = () => {
            const c = document.createElement('canvas');
            c.width = c.height = 128;
            const side = Math.min(img.width, img.height);
            c.getContext('2d').drawImage(img, (img.width - side) / 2, (img.height - side) / 2, side, side, 0, 0, 128, 128);
            URL.revokeObjectURL(url);
            resolve(c.toDataURL('image/png'));
        };
        img.onerror = () => { URL.revokeObjectURL(url); reject(new Error('File bukan gambar yang bisa dibaca.')); };
        img.src = url;
    });
}
function tampilPreview(key) {
    const wrap = document.getElementById(`${key}ImagePreviewWrap`);
    const img = document.getElementById(`${key}ImagePreview`);
    const src = pendingImage[key];
    wrap.style.display = src ? 'flex' : 'none';
    if (src) img.src = src; else img.removeAttribute('src');
}

function cardHtml(p) {
    const bal = getEffectiveAssetBalance(p);
    const blur = isAssetBalanceHidden ? 'hidden-amount' : '';
    const b = infoBudget(p, cachedBudgetTxs);
    const goal = safeFloat(p.goal_amount);
    let footer = '';
    if (b) {
        const pct = b.amount > 0 ? Math.round((b.remaining / b.amount) * 100) : 0;
        footer = `<div class="asset-progress-track"><div class="asset-progress-fill" style="width:${pct}%;"></div></div>
                  <div class="asset-pocket-meta-row"><span>Budget sisa ${pct}%</span><span>s/d ${tglPendek(b.end)}</span></div>`;
    } else if (goal > 0) {
        const pct = Math.min(100, Math.max(0, Math.round((bal / goal) * 100)));
        footer = `<div class="asset-progress-track"><div class="asset-progress-fill" style="width:${pct}%;"></div></div>
                  <div class="asset-pocket-meta-row"><span>Target ${pct}%</span></div>`;
    }
    return `
        <button type="button" class="asset-pocket-card asset-clickable" data-pocket-id="${escapeHtml(p.id)}">
            ${visualHtml(p, 'fa-wallet')}
            <div style="min-width:0;">
                <div class="asset-pocket-name">${escapeHtml(p.name)}</div>
                <div class="asset-pocket-balance ${blur}">${rupiah(bal)}</div>
            </div>
            <div>${footer}</div>
        </button>`;
}

function fixedRowHtml(item) {
    return `
        <button type="button" class="fixed-asset-row asset-clickable" data-fixed-id="${escapeHtml(item.id)}">
            ${visualHtml(item, 'fa-box-open')}
            <div style="min-width:0; flex:1;">
                <div class="asset-pocket-name">${escapeHtml(item.name)}</div>
                <div class="asset-pocket-note ${isAssetBalanceHidden ? 'hidden-amount' : ''}">${rupiah(safeFloat(item.value))}</div>
            </div>
            <i class="fa-solid fa-chevron-right" style="color:var(--text-secondary);"></i>
        </button>`;
}

function renderListAset() {
    const container = document.getElementById('listAsetContainer');
    if (!container) return;
    const aset = activeAssetFilter === 'aset';
    const semua = activeAssetFilter === 'semua';
    const list = cachedAssetsList.filter(p => semua || isAset(p) === aset);
    const barang = cachedFixedAssetsList.reduce((s, f) => s + safeFloat(f.value), 0);
    const total = list.reduce((s, p) => s + getEffectiveAssetBalance(p), 0) + (aset ? barang : 0);
    const reserved = list.reduce((s, p) => s + (infoBudget(p, cachedBudgetTxs)?.reserved || 0), 0);

    document.getElementById('labelTotalKantong').textContent = semua ? 'Total Semua Saldo' : aset ? 'Total Nilai Aset' : 'Total Saldo Dompet';
    const totalEl = document.getElementById('totalSaldoAsetDisplay');
    totalEl.textContent = rupiah(total);
    totalEl.classList.toggle('hidden-amount', isAssetBalanceHidden);
    document.getElementById('totalCountAsetBadge').textContent =
        `${list.length + (aset ? cachedFixedAssetsList.length : 0)} ${aset ? 'Aset' : semua ? 'Kantong' : 'Dompet'}`;

    const info = document.getElementById('dompetBudgetInfo');
    info.style.display = aset ? 'none' : 'block';
    info.textContent = `Terikat budget: ${rupiah(reserved)} • Saldo bebas: ${rupiah(total - reserved)}`;
    info.classList.toggle('hidden-amount', isAssetBalanceHidden);

    document.getElementById('btnOpenModalTambahKantong').innerHTML = `<i class="fa-solid fa-plus"></i> ${aset ? 'Aset Investasi' : 'Dompet'}`;
    document.getElementById('btnOpenModalIsiBudget').style.display = aset ? 'none' : '';
    document.getElementById('wrapAsetBarang').style.display = aset ? 'block' : 'none';

    container.innerHTML = list.length
        ? `<div class="asset-pocket-grid">${list.map(cardHtml).join('')}</div>`
        : `<div class="card-box" style="text-align:center; font-size:0.8125rem;">Belum ada ${aset ? 'aset investasi' : 'dompet'}.</div>`;

    document.getElementById('listFixedAssetsContainer').innerHTML = cachedFixedAssetsList.length
        ? cachedFixedAssetsList.map(fixedRowHtml).join('')
        : `<p style="font-size:0.78rem; color:var(--text-secondary); text-align:center; padding:10px 0;">Belum ada aset barang.</p>`;
    const fixedTotal = document.getElementById('totalFixedAssetDisplay');
    fixedTotal.textContent = rupiah(barang);
    fixedTotal.classList.toggle('hidden-amount', isAssetBalanceHidden);
}

async function renderKekayaanBersih() {
    const userId = await getCurrentUserId();
    const { data, error } = await supabaseClient.from('debts').select('direction, remaining').eq('user_id', userId).gt('remaining', 0);
    const el = document.getElementById('netWorthDisplay');
    if (error || !el) return;
    const debt = (data || []).reduce((s, d) => s + (d.direction === 'piutang' ? 1 : -1) * safeFloat(d.remaining), 0);
    const net = cachedAssetsList.reduce((s, p) => s + getEffectiveAssetBalance(p), 0)
        + cachedFixedAssetsList.reduce((s, f) => s + safeFloat(f.value), 0) + debt;
    el.textContent = rupiah(net);
    el.classList.toggle('hidden-amount', isAssetBalanceHidden);
}

async function muatDaftarAset() {
    try {
        const userId = await getCurrentUserId();
        const [assetsRes, trfRes, fixedRes] = await Promise.all([
            supabaseClient.from('assets').select('*').eq('user_id', userId).order('created_at', { ascending: true }),
            supabaseClient.from('asset_transfers').select('*').eq('user_id', userId).order('transfer_date', { ascending: false }).limit(20),
            supabaseClient.from('fixed_assets').select('*').eq('user_id', userId).order('created_at', { ascending: false })
        ]);
        const failed = [assetsRes, trfRes, fixedRes].find(r => r.error);
        if (failed) throw failed.error;
        cachedAssetsList = assetsRes.data || [];
        cachedTransfersList = trfRes.data || [];
        cachedFixedAssetsList = fixedRes.data || [];

        const starts = cachedAssetsList.filter(punyaBudget).map(p => String(p.bud_start).slice(0, 10)).sort();
        cachedBudgetTxs = [];
        if (starts.length) {
            const { data, error } = await ambilSemua(() => supabaseClient.from('transactions')
                .select('asset_id, amount, transaction_date').eq('user_id', userId).gte('transaction_date', starts[0]));
            if (error) throw error;
            cachedBudgetTxs = data || [];
        }

        renderListAset();
        syncTransferAssetDropdowns();
        renderRiwayatTransfer();
        await renderKekayaanBersih();
    } catch (err) {
        console.error('Gagal memuat daftar dompet:', err);
        showToast('Gagal memuat data dompet: ' + err.message, 'error');
    }
}
window.muatDaftarAset = muatDaftarAset;

function syncTransferAssetDropdowns() {
    const build = (ph) => `<option value="">${ph}</option>` + cachedAssetsList.map(a =>
        `<option value="${escapeHtml(a.id)}">${escapeHtml(a.name)} (${rupiah(getEffectiveAssetBalance(a))})</option>`).join('');
    document.getElementById('transferFromAsset').innerHTML = build('Pilih asal');
    document.getElementById('transferToAsset').innerHTML = build('Pilih tujuan');
}

function renderRiwayatTransfer() {
    const container = document.getElementById('listRiwayatTransferContainer');
    document.getElementById('badgeCountTransfer').textContent = `(${cachedTransfersList.length})`;
    const nama = (id, fb) => escapeHtml(cachedAssetsList.find(a => String(a.id) === String(id))?.name || fb);
    container.innerHTML = cachedTransfersList.length ? cachedTransfersList.map(tr => `
        <div class="mini-row">
            <div>
                <div style="font-size:0.8125rem; font-weight:700;">${nama(tr.from_asset_id, 'Asal')} &rarr; ${nama(tr.to_asset_id, 'Tujuan')}</div>
                <div style="font-size:0.75rem; color:var(--text-secondary);">${tglPendek(tr.transfer_date)}</div>
            </div>
            <strong style="font-size:0.8125rem;">${rupiah(safeFloat(tr.amount))}</strong>
        </div>`).join('')
        : `<p style="font-size:0.75rem; color:var(--text-secondary); text-align:center;">Belum ada riwayat pindah saldo.</p>`;
}

// ---------------- Form dompet / aset ----------------
function bukaModalKantong(pocketId = null) {
    const p = pocketId ? cachedAssetsList.find(i => String(i.id) === String(pocketId)) : null;
    if (pocketId && !p) return;
    const grup = p ? (p.grup || 'dompet') : (activeAssetFilter === 'aset' ? 'aset' : 'dompet');
    document.getElementById('formKantongModal').reset();
    document.getElementById('editPocketId').value = p?.id || '';
    document.getElementById('modalKantongTitle').textContent = p ? `Edit: ${p.name}` : (grup === 'aset' ? 'Tambah Aset Investasi' : 'Tambah Dompet');
    document.getElementById('pocketName').value = p?.name || '';
    document.getElementById('pocketGroupSelect').value = grup;
    const iconSel = document.getElementById('pocketIconSelect');
    iconSel.value = p?.icon || (grup === 'aset' ? 'fa-seedling' : 'fa-wallet');
    if (iconSel.selectedIndex < 0) iconSel.value = 'fa-wallet';
    document.getElementById('pocketCategorySelect').value = p?.category_id || '';
    document.getElementById('pocketGoalAmount').value = safeFloat(p?.goal_amount) > 0 ? Math.round(safeFloat(p.goal_amount)).toLocaleString('id-ID') : '';
    // saldo bisa dikoreksi untuk aset (nilai investasi naik/turun)
    document.getElementById('wrapPocketInitialBalance').style.display = !p || isAset(p) ? 'block' : 'none';
    document.getElementById('labelPocketBalance').textContent = p ? 'Nilai Sekarang (Rp)' : 'Saldo Awal (Rp)';
    document.getElementById('pocketInitialBalance').value = p ? Math.round(safeFloat(p.balance)).toLocaleString('id-ID') : '';
    pendingImage.pocket = p?.image_url || null;
    tampilPreview('pocket');
    document.getElementById('modalFormKantong').style.display = 'flex';
}

function bukaModalFixedAsset(itemId = null) {
    const f = itemId ? cachedFixedAssetsList.find(i => String(i.id) === String(itemId)) : null;
    if (itemId && !f) return;
    document.getElementById('formFixedAssetModal').reset();
    document.getElementById('editFixedAssetId').value = f?.id || '';
    document.getElementById('modalFixedAssetTitle').textContent = f ? 'Ubah Aset Barang' : 'Tambah Aset Barang';
    document.getElementById('fixedAssetName').value = f?.name || '';
    document.getElementById('fixedAssetIcon').value = f?.icon || 'fa-box-open';
    document.getElementById('fixedAssetValue').value = f ? Math.round(safeFloat(f.value)).toLocaleString('id-ID') : '';
    document.getElementById('fixedAssetNotes').value = f?.notes || '';
    pendingImage.fixed = f?.image_url || null;
    tampilPreview('fixed');
    document.getElementById('modalFormFixedAsset').style.display = 'flex';
}

// ---------------- Budget ----------------
function hitungAkhirBudget() {
    const val = document.getElementById('budgetDuration').value;
    const today = getTanggalHariIni();
    const custom = document.getElementById('wrapBudgetCustom');
    custom.style.display = val === 'custom' ? 'block' : 'none';
    let end = '';
    if (val === 'custom') end = document.getElementById('budgetEndDate').value;
    else if (val.endsWith('d')) end = tambahHari(today, parseInt(val, 10) - 1);
    else end = tambahHari(tambahBulan(today, parseInt(val, 10)), -1);
    document.getElementById('budgetEndPreview').textContent = `Berlaku sampai: ${end ? tglPendek(end) : "-"}`;
    return end;
}

function isiFormBudget() {
    const p = cachedAssetsList.find(i => String(i.id) === document.getElementById('budgetPocketSelect').value);
    const b = p ? infoBudget(p, cachedBudgetTxs) : null;
    document.getElementById('budgetAmount').value = '';
    document.getElementById('budgetDuration').value = b ? 'custom' : '1';
    document.getElementById('budgetEndDate').value = b ? b.end : '';
    document.getElementById('btnHapusBudget').style.display = b ? '' : 'none';
    document.getElementById('budgetSource').innerHTML = '<option value="">Saldo dompet ini</option>' + cachedAssetsList
        .filter(a => !isAset(a) && String(a.id) !== String(p?.id))
        .map(a => `<option value="${escapeHtml(a.id)}">${escapeHtml(a.name)} (${rupiah(getEffectiveAssetBalance(a))})</option>`).join('');
    document.getElementById('labelBudgetAmount').textContent = 'Tambah dana dari dompet lain (Rp, opsional)';
    hitungAkhirBudget();
}

// Dengan sumber dana: nominal dipindahkan ke dompet ini, saldo naik, budget ikut naik
function gantiSumberBudget() {
    const isi = !!document.getElementById('budgetSource').value;
    document.getElementById('labelBudgetAmount').textContent = isi ? 'Nominal dipindahkan (Rp)' : 'Tambah dana dari dompet lain (Rp, opsional)';
    if (!isi) document.getElementById('budgetAmount').value = '';
}

async function bukaModalIsiBudget(pocketId = '') {
    if (!cachedAssetsList.length) await muatDaftarAset();
    const sel = document.getElementById('budgetPocketSelect');
    sel.innerHTML = '<option value="">Pilih dompet</option>' + cachedAssetsList.filter(p => !isAset(p)).map(p =>
        `<option value="${escapeHtml(p.id)}">${escapeHtml(p.name)} (${rupiah(getEffectiveAssetBalance(p))})</option>`).join('');
    sel.value = pocketId || '';
    isiFormBudget();
    document.getElementById('modalIsiBudget').style.display = 'flex';
}
window.bukaModalIsiBudget = bukaModalIsiBudget;

async function simpanBudget(id, payload, pesan) {
    const userId = await getCurrentUserId();
    const { error } = await supabaseClient.from('assets').update(payload).eq('id', id).eq('user_id', userId);
    if (error) {
        showToast('Gagal menyimpan budget: ' + error.message, 'error');
        return false;
    }
    document.getElementById('modalIsiBudget').style.display = 'none';
    showToast(pesan, 'success');
    await syncSemuaTampilan();
    return true;
}

// ---------------- Detail (muncul saat kartu diklik) ----------------
function bukaDetail(type, id) {
    const list = type === 'pocket' ? cachedAssetsList : cachedFixedAssetsList;
    const item = list.find(i => String(i.id) === String(id));
    if (!item) return;
    detailTarget = { type, id: item.id };
    const pocket = type === 'pocket';
    const value = pocket ? getEffectiveAssetBalance(item) : safeFloat(item.value);
    const b = pocket ? infoBudget(item, cachedBudgetTxs) : null;

    document.getElementById('detailTitle').textContent = item.name;
    let html = `<div class="detail-head">${visualHtml(item, pocket ? 'fa-wallet' : 'fa-box-open')}<strong>${rupiah(value)}</strong></div>`;
    if (b) {
        html += `<div class="detail-line"><span>Total budget (sisa + terpakai)</span><b>${rupiah(b.amount)}</b></div>
                 <div class="detail-line"><span>Terpakai</span><b>${rupiah(b.spent)}</b></div>
                 <div class="detail-line"><span>Sisa budget</span><b>${rupiah(b.remaining)}</b></div>
                 <div class="detail-line"><span>Berlaku sampai</span><b>${tglPendek(b.end)} (${b.daysLeft} hari)</b></div>`;
    }
    if (!pocket && item.notes) html += `<div class="detail-line"><span>Catatan</span><b>${escapeHtml(item.notes)}</b></div>`;
    document.getElementById('detailBody').innerHTML = html;

    document.getElementById('detailBtnTopup').style.display = pocket && !isAset(item) ? '' : 'none';
    document.getElementById('detailBtnBudget').style.display = pocket && !isAset(item) ? '' : 'none';
    document.getElementById('detailBtnTransfer').style.display = pocket ? '' : 'none';
    document.getElementById('modalDetail').style.display = 'flex';
}

async function hapusDetail() {
    const { type, id } = detailTarget;
    const pocket = type === 'pocket';
    const item = (pocket ? cachedAssetsList : cachedFixedAssetsList).find(i => String(i.id) === String(id));
    const sisa = pocket ? getEffectiveAssetBalance(item) : 0;
    const warn = sisa > 0 ? `\n\nMasih ada saldo ${rupiah(sisa)}. Pindahkan dulu jika tidak ingin saldo ini hilang dari catatan.` : '';
    document.getElementById('modalDetail').style.display = 'none';
    if (!await showConfirmDialog(`Hapus "${item.name}"?${warn}`, 'Hapus', 'Hapus')) return;
    const userId = await getCurrentUserId();
    const { error } = await supabaseClient.from(pocket ? 'assets' : 'fixed_assets').delete().eq('id', id).eq('user_id', userId);
    if (error) return showToast('Gagal menghapus: ' + error.message, 'error');
    showToast('Berhasil dihapus.', 'success');
    await syncSemuaTampilan();
}

function initAssetEvents() {
    const $ = (id) => document.getElementById(id);
    const tutup = (btn, modal) => $(btn).addEventListener('click', () => { $(modal).style.display = 'none'; });
    tutup('btnTutupModalKantong', 'modalFormKantong');
    tutup('btnTutupModalIsiBudget', 'modalIsiBudget');
    tutup('btnTutupModalTransfer', 'modalTransferDompet');
    tutup('btnTutupModalFixedAsset', 'modalFormFixedAsset');
    tutup('btnTutupDetail', 'modalDetail');

    $('btnOpenModalTambahKantong').addEventListener('click', () => bukaModalKantong(null));
    $('btnOpenModalFixedAsset').addEventListener('click', () => bukaModalFixedAsset(null));
    $('btnOpenModalIsiBudget').addEventListener('click', () => bukaModalIsiBudget(''));
    $('budgetPocketSelect').addEventListener('change', isiFormBudget);
    $('budgetSource').addEventListener('change', gantiSumberBudget);
    $('budgetDuration').addEventListener('change', hitungAkhirBudget);
    $('budgetEndDate').addEventListener('change', hitungAkhirBudget);
    $('btnQuickTransferHeader').addEventListener('click', () => {
        $('formTransferAset').reset();
        $('transferDate').value = getTanggalHariIni();
        $('modalTransferDompet').style.display = 'flex';
    });

    $('listAsetContainer').addEventListener('click', (e) => {
        const c = e.target.closest('[data-pocket-id]');
        if (c) bukaDetail('pocket', c.dataset.pocketId);
    });
    $('listFixedAssetsContainer').addEventListener('click', (e) => {
        const c = e.target.closest('[data-fixed-id]');
        if (c) bukaDetail('fixed', c.dataset.fixedId);
    });
    $('detailBtnTopup').addEventListener('click', () => {
        $('modalDetail').style.display = 'none';
        bukaModalCatat('masuk');
        $('incomeDompetSelect').value = detailTarget.id;
        $('incomePocketSelect').value = 'Tambah saldo';
    });
    $('detailBtnBudget').addEventListener('click', () => { $('modalDetail').style.display = 'none'; bukaModalIsiBudget(detailTarget.id); });
    $('detailBtnTransfer').addEventListener('click', () => {
        $('modalDetail').style.display = 'none';
        $('formTransferAset').reset();
        $('transferFromAsset').value = detailTarget.id;
        $('transferDate').value = getTanggalHariIni();
        $('modalTransferDompet').style.display = 'flex';
    });
    $('detailBtnEdit').addEventListener('click', () => {
        $('modalDetail').style.display = 'none';
        (detailTarget.type === 'pocket' ? bukaModalKantong : bukaModalFixedAsset)(detailTarget.id);
    });
    $('detailBtnDelete').addEventListener('click', hapusDetail);

    ['pocket', 'fixed'].forEach(key => {
        $(`${key}ImageInput`).addEventListener('change', async (e) => {
            const file = e.target.files[0];
            if (!file) return;
            try { pendingImage[key] = await bacaGambar(file); tampilPreview(key); }
            catch (err) { showToast(err.message, 'error'); }
        });
        $(`${key}ImageRemove`).addEventListener('click', () => {
            pendingImage[key] = null; $(`${key}ImageInput`).value = ''; tampilPreview(key);
        });
    });

    $('formKantongModal').addEventListener('submit', async (e) => {
        e.preventDefault();
        const editId = $('editPocketId').value;
        const old = cachedAssetsList.find(i => String(i.id) === editId);
        const name = $('pocketName').value.trim();
        if (!name) return showToast('Nama wajib diisi.', 'warning');
        const data = {
            name,
            grup: $('pocketGroupSelect').value,
            icon: $('pocketIconSelect').value,
            image_url: pendingImage.pocket,
            category_id: $('pocketCategorySelect').value || null,
            goal_amount: safeFloat($('pocketGoalAmount').value) || null
        };
        // kategori lama dipertahankan agar aturan database untuk kantong lama tetap terpenuhi
        if (old && !data.category_id) data.category_id = old.category_id || null;
        if (data.grup === 'aset') Object.assign(data, { bud_amount: 0, bud_start: null, bud_end: null });

        await runWithLock('save-pocket', $('btnSubmitPocket'), async () => {
            try {
                const userId = await getCurrentUserId();
                const balance = safeFloat($('pocketInitialBalance').value);
                let res;
                if (editId) {
                    if (isAset(old)) data.balance = balance;
                    res = await supabaseClient.from('assets').update({ ...data, updated_at: new Date().toISOString() }).eq('id', editId).eq('user_id', userId);
                } else {
                    res = await supabaseClient.from('assets').insert([{ ...data, user_id: userId, asset_type: 'Bank', kind: 'utama', balance, budget_amount: 0 }]);
                }
                if (res.error) throw res.error;
                $('modalFormKantong').style.display = 'none';
                showToast('Tersimpan.', 'success');
                await syncSemuaTampilan();
            } catch (err) {
                showToast('Gagal menyimpan: ' + err.message, 'error');
            }
        });
    });

    $('formFixedAssetModal').addEventListener('submit', async (e) => {
        e.preventDefault();
        const editId = $('editFixedAssetId').value;
        const name = $('fixedAssetName').value.trim();
        if (!name) return showToast('Nama aset wajib diisi.', 'warning');
        const data = {
            name, icon: $('fixedAssetIcon').value, image_url: pendingImage.fixed,
            value: safeFloat($('fixedAssetValue').value), notes: $('fixedAssetNotes').value.trim()
        };
        await runWithLock('save-fa', $('btnSubmitFixedAsset'), async () => {
            try {
                const userId = await getCurrentUserId();
                const res = editId
                    ? await supabaseClient.from('fixed_assets').update({ ...data, updated_at: new Date().toISOString() }).eq('id', editId).eq('user_id', userId)
                    : await supabaseClient.from('fixed_assets').insert([{ ...data, user_id: userId }]);
                if (res.error) throw res.error;
                $('modalFormFixedAsset').style.display = 'none';
                showToast('Aset tersimpan.', 'success');
                await syncSemuaTampilan();
            } catch (err) {
                showToast('Gagal menyimpan: ' + err.message, 'error');
            }
        });
    });

    $('formIsiBudget').addEventListener('submit', async (e) => {
        e.preventDefault();
        const id = $('budgetPocketSelect').value;
        const p = cachedAssetsList.find(i => String(i.id) === id);
        const amount = safeFloat($('budgetAmount').value);
        const end = hitungAkhirBudget();
        const today = getTanggalHariIni();
        if (!p) return showToast('Pilih dompet.', 'warning');
        if (!end || end < today) return showToast('Pilih tanggal akhir mulai hari ini.', 'warning');
        const b = infoBudget(p, cachedBudgetTxs);
        // mengubah budget yang masih aktif tidak mengulang hitungan pemakaian
        const start = b ? b.start : today;
        const sumber = cachedAssetsList.find(i => String(i.id) === $('budgetSource').value);
        if (sumber && amount <= 0) return showToast('Isi nominal yang dipindahkan.', 'warning');
        if (!sumber && amount > 0) return showToast('Pilih dompet sumber dana, atau kosongkan nominal.', 'warning');
        if (sumber && amount > getEffectiveAssetBalance(sumber)) return showToast('Saldo sumber dana tidak cukup.', 'warning');
        await runWithLock('budget', $('btnSubmitFillBudget'), async () => {
            if (sumber) {
                const key = getStickyRequestKey('fill', `${sumber.id}|${id}|${amount}|${end}`);
                const { error } = await supabaseClient.rpc('rpc_transfer_asset', {
                    p_from_asset_id: sumber.id, p_to_asset_id: id, p_amount: amount,
                    p_transfer_date: today, p_notes: 'Isi budget', p_request_key: key
                });
                if (error) return showToast('Gagal memindahkan dana: ' + error.message, 'error');
            }
            // key baru dihapus setelah budget tersimpan, agar coba ulang tidak memindahkan dana lagi
            const ok = await simpanBudget(id, { bud_amount: 0, bud_start: start, bud_end: end }, 'Budget disimpan. Uang masuk akan menambah budget otomatis.');
            if (ok) clearStickyRequestKey('fill');
        });
    });
    $('btnHapusBudget').addEventListener('click', async () => {
        const id = $('budgetPocketSelect').value;
        if (!await showConfirmDialog('Hapus budget dompet ini? Sisanya menjadi saldo bebas.', 'Hapus Budget', 'Hapus')) return;
        await simpanBudget(id, { bud_amount: 0, bud_start: null, bud_end: null }, 'Budget dihapus.');
    });

    $('formTransferAset').addEventListener('submit', async (e) => {
        e.preventDefault();
        const fromId = $('transferFromAsset').value, toId = $('transferToAsset').value;
        const amount = safeFloat($('transferAmount').value);
        const date = $('transferDate').value || getTanggalHariIni();
        const notes = $('transferNotes').value.trim();
        if (!fromId || !toId || fromId === toId) return showToast('Pilih dua tempat yang berbeda.', 'warning');
        if (amount <= 0) return showToast('Nominal harus lebih dari 0.', 'warning');
        const key = getStickyRequestKey('trf', `${fromId}|${toId}|${amount}|${date}|${notes}`);
        await runWithLock('transfer-pocket', $('btnSubmitTransferAset'), async () => {
            const { error } = await supabaseClient.rpc('rpc_transfer_asset', {
                p_from_asset_id: fromId, p_to_asset_id: toId, p_amount: amount,
                p_transfer_date: date, p_notes: notes, p_request_key: key
            });
            if (error) return showToast('Gagal pindah saldo: ' + error.message, 'error');
            clearStickyRequestKey('trf');
            $('modalTransferDompet').style.display = 'none';
            $('transferAmount').value = ''; $('transferNotes').value = '';
            showToast('Saldo berhasil dipindahkan.', 'success');
            await syncSemuaTampilan();
        });
    });

    $('assetFilterChips').addEventListener('click', (e) => {
        const btn = e.target.closest('button[data-filter]');
        if (!btn) return;
        activeAssetFilter = btn.dataset.filter;
        document.querySelectorAll('#assetFilterChips .pill-btn').forEach(b => b.classList.toggle('active', b === btn));
        renderListAset();
    });
    $('btnToggleAssetEye').addEventListener('click', () => {
        isAssetBalanceHidden = !isAssetBalanceHidden;
        $('assetEyeIcon').className = isAssetBalanceHidden ? 'fa-solid fa-eye-slash' : 'fa-solid fa-eye';
        renderListAset();
        renderKekayaanBersih();
    });
}
window.initAssetEvents = initAssetEvents;
