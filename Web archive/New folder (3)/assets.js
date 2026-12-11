// ============================================================================
// DOMPT - ASSETS.JS (GRID DOMPET MENYAMPING, LOGO INSTITUSI & ASET GRAMASI)
// ============================================================================

let cachedAssetsList = [];
let cachedTransfersList = [];
let activeAssetFilter = 'Semua';
let isAssetBalanceHidden = true;

const ASSET_CATEGORY_META = {
    'Bank': { label: 'Kas & Bank', icon: 'fa-building-columns', accent: '#4338CA' },
    'E-Wallet': { label: 'E-Wallet', icon: 'fa-qrcode', accent: '#6366F1' },
    'Tunai': { label: 'Uang Tunai', icon: 'fa-money-bill-wave', accent: '#818CF8' },
    'Emas / Investasi': { label: 'Investasi & Emas', icon: 'fa-coins', accent: '#9A5B00' },
    'Tabungan': { label: 'Tabungan', icon: 'fa-piggy-bank', accent: '#4338CA' },
    'Emas': { label: 'Emas', icon: 'fa-coins', accent: '#9A5B00' }
};

function detectInstitutionVisual(name = '', type = '') {
    const n = String(name).toLowerCase();
    if (n.includes('bca')) return { icon: 'fa-building-columns', color: '#0060AF', bg: 'rgba(0, 96, 175, 0.12)', tag: 'BCA' };
    if (n.includes('bri')) return { icon: 'fa-building-columns', color: '#00529C', bg: 'rgba(0, 82, 156, 0.12)', tag: 'BRI' };
    if (n.includes('mandiri')) return { icon: 'fa-building-columns', color: '#003D79', bg: 'rgba(0, 61, 121, 0.12)', tag: 'MDR' };
    if (n.includes('bni')) return { icon: 'fa-building-columns', color: '#F15A23', bg: 'rgba(241, 90, 35, 0.12)', tag: 'BNI' };
    if (n.includes('jago')) return { icon: 'fa-bolt', color: '#D97706', bg: 'rgba(217, 119, 6, 0.14)', tag: 'JAGO' };
    if (n.includes('seabank')) return { icon: 'fa-water', color: '#EA580C', bg: 'rgba(234, 88, 12, 0.12)', tag: 'SEA' };
    if (n.includes('gopay')) return { icon: 'fa-wallet', color: '#00AED6', bg: 'rgba(0, 174, 214, 0.12)', tag: 'GPY' };
    if (n.includes('ovo')) return { icon: 'fa-circle-dot', color: '#4C3494', bg: 'rgba(76, 52, 148, 0.12)', tag: 'OVO' };
    if (n.includes('dana')) return { icon: 'fa-credit-card', color: '#118EEA', bg: 'rgba(17, 142, 234, 0.12)', tag: 'DANA' };
    if (n.includes('shopee') || n.includes('shoppe')) return { icon: 'fa-bag-shopping', color: '#EE4D2D', bg: 'rgba(238, 77, 45, 0.12)', tag: 'SPY' };
    if (n.includes('bibit')) return { icon: 'fa-seedling', color: '#137A4B', bg: 'rgba(19, 122, 75, 0.12)', tag: 'BBT' };
    if (n.includes('emas') || n.includes('antam') || n.includes('ubs') || n.includes('pegadaian') || type === 'Emas / Investasi') {
        return { icon: 'fa-coins', color: '#9A5B00', bg: '#FDF1DC', tag: 'EMAS' };
    }
    if (type === 'Tunai' || n.includes('tunai') || n.includes('cash')) {
        return { icon: 'fa-money-bill-wave', color: '#137A4B', bg: '#E6F4ED', tag: 'CASH' };
    }
    if (type === 'E-Wallet') {
        return { icon: 'fa-qrcode', color: '#4338CA', bg: '#ECEAFB', tag: 'EW' };
    }
    return { icon: 'fa-building-columns', color: '#4338CA', bg: '#ECEAFB', tag: '' };
}

function safeEscape(str) {
    if (typeof window.escapeHtml === 'function') return window.escapeHtml(str);
    return String(str ?? '')
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#39;');
}

function getTodayDateString() {
    if (typeof window.getTanggalHariIni === 'function') return window.getTanggalHariIni();
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

function getCategoryMeta(type) {
    return ASSET_CATEGORY_META[type] || {
        label: type || 'Lainnya',
        icon: 'fa-wallet',
        accent: '#4338CA'
    };
}

function formatSharePercent(amount, total) {
    if (total <= 0 || amount <= 0) return '0%';
    const pct = (amount / total) * 100;
    if (pct < 0.1) return '<0.1%';
    return `${pct.toFixed(1)}%`;
}

function getEffectiveAssetBalance(asset) {
    const grams = safeFloat(asset.gold_grams);
    const price = safeFloat(asset.gold_price_per_gram);
    if (grams > 0 && price > 0) {
        return Math.round(grams * price);
    }
    return safeFloat(asset.balance);
}
window.getEffectiveAssetBalance = getEffectiveAssetBalance;

function renderAssetSummary(allAssets) {
    const totalEl = document.getElementById('totalSaldoAsetDisplay');
    const countEl = document.getElementById('totalCountAsetBadge');
    const barEl = document.getElementById('assetAllocationBar');
    const legendEl = document.getElementById('assetAllocationLegend');

    const totalPositive = allAssets.reduce((sum, a) => sum + Math.max(0, getEffectiveAssetBalance(a)), 0);
    const netTotal = allAssets.reduce((sum, a) => sum + getEffectiveAssetBalance(a), 0);

    if (totalEl) {
        totalEl.textContent = `Rp ${netTotal.toLocaleString('id-ID')}`;
        totalEl.classList.toggle('hidden-amount', isAssetBalanceHidden);
    }
    if (countEl) {
        countEl.textContent = `${allAssets.length} Dompet`;
    }

    if (!barEl || !legendEl) return;

    if (totalPositive <= 0) {
        barEl.innerHTML = `<div class="asset-stacked-seg" style="width:100%; background:var(--border-subtle);"></div>`;
        legendEl.innerHTML = `<span>Belum ada saldo dompet untuk dikalkulasi proporsinya.</span>`;
        return;
    }

    const categoryTotals = {};
    allAssets.forEach(a => {
        const type = a.asset_type || 'Bank';
        const val = Math.max(0, getEffectiveAssetBalance(a));
        if (val > 0) {
            categoryTotals[type] = (categoryTotals[type] || 0) + val;
        }
    });

    const activeSegments = Object.entries(categoryTotals);

    barEl.innerHTML = activeSegments.map(([type, val]) => {
        const meta = getCategoryMeta(type);
        const pct = (val / totalPositive) * 100;
        return `<div class="asset-stacked-seg" style="width:${pct.toFixed(2)}%; background:${meta.accent};" title="${safeEscape(meta.label)}: ${pct.toFixed(1)}%"></div>`;
    }).join('');

    legendEl.innerHTML = activeSegments.map(([type, val]) => {
        const meta = getCategoryMeta(type);
        const pctStr = formatSharePercent(val, totalPositive);
        return `
            <span class="asset-legend-item">
                <span class="asset-legend-dot" style="background:${meta.accent};"></span>
                <span>${safeEscape(meta.label)} (${pctStr})</span>
            </span>
        `;
    }).join('');
}

function buildAssetPocketCardHtml(asset, totalPositiveAll) {
    const grams = safeFloat(asset.gold_grams);
    const pricePerGram = safeFloat(asset.gold_price_per_gram);
    const isGramAsset = grams > 0;
    const bal = getEffectiveAssetBalance(asset);
    const positiveBal = Math.max(0, bal);
    const pctNum = totalPositiveAll > 0 ? Math.min(100, (positiveBal / totalPositiveAll) * 100) : 0;
    const pctText = formatSharePercent(positiveBal, totalPositiveAll);

    const blurCls = isAssetBalanceHidden ? 'hidden-amount' : '';
    const balStr = `Rp ${bal.toLocaleString('id-ID')}`;
    const safeNameHtml = safeEscape(asset.name || 'Dompet');
    const safeNoteHtml = safeEscape(asset.notes || asset.asset_type || 'Simpanan');
    const inst = detectInstitutionVisual(asset.name, asset.asset_type);

    const gramSectionHtml = isGramAsset
        ? `
            <div class="asset-gram-pill">
                <i class="fa-solid fa-scale-balanced"></i>
                <span>${grams.toLocaleString('id-ID', { maximumFractionDigits: 4 })} gr</span>
            </div>
            <div class="asset-pocket-note" style="margin-top:4px;">@ Rp ${pricePerGram.toLocaleString('id-ID')}/gr</div>
            <div class="asset-pocket-balance ${blurCls}" style="color:var(--semantic-green); margin-top:4px;">${balStr}</div>
        `
        : `
            <div class="asset-pocket-balance ${blurCls}" style="color:${bal < 0 ? 'var(--semantic-red)' : 'var(--text-primary)'};">${balStr}</div>
            <div class="asset-pocket-note">${safeNoteHtml}</div>
        `;

    return `
        <article class="asset-pocket-card">
            <i class="fa-solid ${inst.icon} asset-pocket-watermark" style="color:${inst.color};"></i>
            <div class="asset-pocket-top">
                <div class="asset-icon-badge" style="background:${inst.bg}; color:${inst.color};">
                    <i class="fa-solid ${inst.icon}"></i>
                </div>
                <div class="asset-pocket-actions">
                    <button type="button" class="btn-ghost asset-icon-btn" data-asset-action="quick-transfer" data-id="${safeEscape(asset.id)}" title="Transfer">
                        <i class="fa-solid fa-paper-plane"></i>
                    </button>
                    <button type="button" class="btn-ghost asset-icon-btn" data-asset-action="edit" data-id="${safeEscape(asset.id)}" data-name="${safeNameHtml}" data-balance="${bal}" data-grams="${grams}" data-price="${pricePerGram}" title="Edit">
                        <i class="fa-solid fa-pen"></i>
                    </button>
                    <button type="button" class="btn-ghost btn-danger-soft asset-icon-btn" data-asset-action="delete" data-id="${safeEscape(asset.id)}" data-name="${safeNameHtml}" title="Hapus">
                        <i class="fa-solid fa-trash"></i>
                    </button>
                </div>
            </div>

            <div class="asset-pocket-body">
                <div class="asset-pocket-name" title="${safeNameHtml}">${safeNameHtml}</div>
                ${gramSectionHtml}
            </div>

            <div class="asset-pocket-footer">
                <div class="asset-progress-track">
                    <div class="asset-progress-fill" style="width:${pctNum.toFixed(1)}%; background:${inst.color};"></div>
                </div>
                <div class="asset-pocket-meta-row">
                    <span>Porsi</span>
                    <span style="color:var(--accent-indigo);">${pctText}</span>
                </div>
            </div>
        </article>
    `;
}

function renderListAset() {
    const container = document.getElementById('listAsetContainer');
    if (!container) return;

    renderAssetSummary(cachedAssetsList);

    const totalPositiveAll = cachedAssetsList.reduce((sum, a) => sum + Math.max(0, getEffectiveAssetBalance(a)), 0);

    const filtered = activeAssetFilter === 'Semua'
        ? cachedAssetsList
        : cachedAssetsList.filter(a => a.asset_type === activeAssetFilter);

    if (filtered.length === 0) {
        container.innerHTML = `
            <div class="card-box" style="text-align:center; padding:24px 16px;">
                <div style="font-size:1.35rem; color:var(--text-secondary); margin-bottom:6px;">
                    <i class="fa-solid fa-wallet"></i>
                </div>
                <div style="font-size:0.875rem; font-weight:700; color:var(--text-primary);">Belum ada dompet di kategori ini</div>
                <div style="font-size:0.75rem; color:var(--text-secondary); margin-top:4px;">Tambahkan dompet melalui formulir di bawah.</div>
            </div>
        `;
        return;
    }

    if (activeAssetFilter !== 'Semua') {
        container.innerHTML = `
            <div class="asset-pocket-grid">
                ${filtered.map(a => buildAssetPocketCardHtml(a, totalPositiveAll)).join('')}
            </div>
        `;
        return;
    }

    const categoryOrder = ['Bank', 'E-Wallet', 'Tunai', 'Emas / Investasi'];
    const grouped = {};

    filtered.forEach(asset => {
        const key = asset.asset_type || 'Bank';
        if (!grouped[key]) grouped[key] = [];
        grouped[key].push(asset);
    });

    const orderedKeys = [
        ...categoryOrder.filter(k => grouped[k]?.length > 0),
        ...Object.keys(grouped).filter(k => !categoryOrder.includes(k))
    ];

    container.innerHTML = orderedKeys.map(catKey => {
        const items = grouped[catKey];
        const meta = getCategoryMeta(catKey);
        const subTotal = items.reduce((s, x) => s + getEffectiveAssetBalance(x), 0);
        const subShare = formatSharePercent(Math.max(0, subTotal), totalPositiveAll);
        const blurCls = isAssetBalanceHidden ? 'hidden-amount' : '';

        return `
            <section class="asset-group-block">
                <div class="asset-group-header">
                    <div class="asset-group-title">
                        <i class="fa-solid ${meta.icon}" style="color:var(--accent-indigo);"></i>
                        <span>${safeEscape(meta.label)}</span>
                    </div>
                    <div class="asset-group-meta ${blurCls}">Rp ${subTotal.toLocaleString('id-ID')} (${subShare})</div>
                </div>
                <div class="asset-pocket-grid">
                    ${items.map(a => buildAssetPocketCardHtml(a, totalPositiveAll)).join('')}
                </div>
            </section>
        `;
    }).join('');
}

// ================= TRANSFER ANTAR-DOMPET =================
function enforceDistinctTransferTargets() {
    const fromEl = document.getElementById('transferFromAsset');
    const toEl = document.getElementById('transferToAsset');
    if (!fromEl || !toEl) return;

    const fromVal = fromEl.value;
    const toVal = toEl.value;

    Array.from(toEl.options).forEach(opt => {
        opt.disabled = Boolean(fromVal && opt.value === fromVal);
    });
    Array.from(fromEl.options).forEach(opt => {
        opt.disabled = Boolean(toVal && opt.value === toVal);
    });

    if (fromVal && fromVal === toVal) toEl.value = '';

    if (typeof window.syncGlassSelect === 'function') {
        window.syncGlassSelect(fromEl);
        window.syncGlassSelect(toEl);
    }
}

function updateTransferSourceHint() {
    const fromSelect = document.getElementById('transferFromAsset');
    const hintEl = document.getElementById('transferSourceBalanceHint');
    enforceDistinctTransferTargets();
    if (!fromSelect || !hintEl) return;

    const selectedId = fromSelect.value;
    const asset = cachedAssetsList.find(a => String(a.id) === String(selectedId));
    if (!asset) {
        hintEl.textContent = 'Saldo tersedia: Rp 0';
        hintEl.style.color = 'var(--text-secondary)';
        return;
    }
    const bal = getEffectiveAssetBalance(asset);
    hintEl.textContent = `Saldo tersedia: Rp ${bal.toLocaleString('id-ID')}`;
    hintEl.style.color = bal <= 0 ? 'var(--semantic-red)' : 'var(--semantic-green)';
}

function syncTransferAssetDropdowns() {
    const fromEl = document.getElementById('transferFromAsset');
    const toEl = document.getElementById('transferToAsset');
    if (!fromEl || !toEl) return;

    const prevFrom = fromEl.value;
    const prevTo = toEl.value;

    const buildOptions = (placeholder) => {
        let html = `<option value="">${placeholder}</option>`;
        cachedAssetsList.forEach(a => {
            html += `<option value="${safeEscape(a.id)}">${safeEscape(a.name)} (Rp ${getEffectiveAssetBalance(a).toLocaleString('id-ID')})</option>`;
        });
        return html;
    };

    fromEl.innerHTML = buildOptions('-- Pilih Dompet Asal --');
    toEl.innerHTML = buildOptions('-- Pilih Dompet Tujuan --');

    if (prevFrom && cachedAssetsList.some(a => String(a.id) === String(prevFrom))) fromEl.value = prevFrom;
    if (prevTo && cachedAssetsList.some(a => String(a.id) === String(prevTo))) toEl.value = prevTo;

    updateTransferSourceHint();
}

function bukaFormTransferDariAset(assetId) {
    const accordion = document.getElementById('accordionTransferAset');
    const fromEl = document.getElementById('transferFromAsset');
    const toEl = document.getElementById('transferToAsset');
    if (accordion) accordion.open = true;

    if (fromEl) fromEl.value = assetId;
    if (toEl && String(toEl.value) === String(assetId)) toEl.value = '';
    updateTransferSourceHint();
    accordion?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    setTimeout(() => document.getElementById('transferAmount')?.focus(), 180);
}

function renderRiwayatTransfer() {
    const container = document.getElementById('listRiwayatTransferContainer');
    const badgeEl = document.getElementById('badgeCountTransfer');
    if (badgeEl) badgeEl.textContent = `(${cachedTransfersList.length})`;
    if (!container) return;

    if (cachedTransfersList.length === 0) {
        container.innerHTML = `<p style="font-size:0.75rem; color:var(--text-secondary); text-align:center; padding:8px 0;">Belum ada riwayat mutasi transfer.</p>`;
        return;
    }

    container.innerHTML = cachedTransfersList.map(tr => {
        const fromAssetObj = cachedAssetsList.find(a => String(a.id) === String(tr.from_asset_id));
        const toAssetObj = cachedAssetsList.find(a => String(a.id) === String(tr.to_asset_id));
        const fromName = safeEscape(fromAssetObj?.name || tr.from_asset_name || 'Dompet Asal');
        const toName = safeEscape(toAssetObj?.name || tr.to_asset_name || 'Dompet Tujuan');
        const dateClean = safeEscape(String(tr.transfer_date || '').substring(0, 10));
        const noteText = tr.notes ? ` • ${safeEscape(tr.notes)}` : '';
        const amt = safeFloat(tr.amount);

        return `
            <div style="display:flex; justify-content:space-between; align-items:center; gap:10px; padding:10px 12px; border-radius:12px; background:var(--surface-muted);">
                <div style="min-width:0; flex:1;">
                    <div style="font-size:0.8125rem; font-weight:700; color:var(--text-primary); display:flex; align-items:center; gap:6px; flex-wrap:wrap;">
                        <span>${fromName}</span>
                        <i class="fa-solid fa-arrow-right" style="font-size:0.75rem; color:var(--accent-indigo);"></i>
                        <span>${toName}</span>
                    </div>
                    <div style="font-size:0.75rem; color:var(--text-secondary); margin-top:2px; white-space:nowrap; overflow:hidden; text-overflow:ellipsis;">
                        ${dateClean}${noteText}
                    </div>
                </div>
                <div style="display:flex; align-items:center; gap:8px; flex-shrink:0;">
                    <strong style="font-size:0.8125rem; color:var(--accent-indigo); font-variant-numeric:tabular-nums;">Rp ${amt.toLocaleString('id-ID')}</strong>
                    <button type="button" class="btn-ghost btn-danger-soft asset-icon-btn" data-transfer-action="delete" data-id="${safeEscape(tr.id)}" title="Batalkan & Kembalikan Saldo">
                        <i class="fa-solid fa-rotate-left"></i>
                    </button>
                </div>
            </div>
        `;
    }).join('');
}

async function muatRiwayatTransfer() {
    try {
        const userId = await getCurrentUserId();
        const { data, error } = await supabaseClient
            .from('asset_transfers')
            .select('*')
            .eq('user_id', userId)
            .order('transfer_date', { ascending: false })
            .order('created_at', { ascending: false })
            .limit(25);
        if (error) throw error;
        cachedTransfersList = data || [];
        renderRiwayatTransfer();
    } catch (err) {
        console.error('Gagal memuat riwayat transfer:', err);
    }
}
window.muatRiwayatTransfer = muatRiwayatTransfer;

async function prosesTransferAntarAset(e) {
    e.preventDefault();

    const fromId = document.getElementById('transferFromAsset')?.value || '';
    const toId = document.getElementById('transferToAsset')?.value || '';
    const amount = safeFloat(document.getElementById('transferAmount')?.value);
    const transferDate = document.getElementById('transferDate')?.value || getTodayDateString();
    const notes = (document.getElementById('transferNotes')?.value || '').trim();

    if (!fromId || !toId) return showToast('Pilih dompet asal dan dompet tujuan terlebih dahulu.', 'warning');
    if (String(fromId) === String(toId)) return showToast('Dompet asal dan dompet tujuan tidak boleh sama.', 'warning');
    if (!amount || amount <= 0) return showToast('Nominal transfer harus lebih dari Rp 0.', 'warning');

    const sourceAsset = cachedAssetsList.find(a => String(a.id) === String(fromId));
    const destAsset = cachedAssetsList.find(a => String(a.id) === String(toId));
    if (!sourceAsset || !destAsset) return showToast('Data dompet tidak ditemukan.', 'error');

    const currentSourceBal = getEffectiveAssetBalance(sourceAsset);
    if (amount > currentSourceBal) {
        return showToast(`Saldo ${sourceAsset.name} tidak mencukupi (tersedia Rp ${currentSourceBal.toLocaleString('id-ID')}).`, 'warning');
    }

    const sig = `${fromId}|${toId}|${amount}|${transferDate}|${notes}`;
    const reqKey = typeof window.getStickyRequestKey === 'function'
        ? window.getStickyRequestKey('trf', sig)
        : generateRequestKey('trf');

    const submitBtn = document.getElementById('btnSubmitTransferAset');
    await runWithLock('transfer-asset', submitBtn, async () => {
        try {
            await getCurrentUserId();
            const { error } = await supabaseClient.rpc('rpc_transfer_asset', {
                p_from_asset_id: fromId,
                p_to_asset_id: toId,
                p_amount: amount,
                p_transfer_date: transferDate,
                p_notes: notes,
                p_request_key: reqKey
            });
            if (error) throw error;

            if (typeof window.clearStickyRequestKey === 'function') window.clearStickyRequestKey('trf');

            showToast(`Transfer Rp ${amount.toLocaleString('id-ID')} (${sourceAsset.name} → ${destAsset.name}) berhasil!`, 'success');
            document.getElementById('transferAmount').value = '';
            document.getElementById('transferNotes').value = '';
            const tDateEl = document.getElementById('transferDate');
            if (tDateEl) tDateEl.value = getTodayDateString();

            const historyAcc = document.getElementById('accordionRiwayatTransfer');
            if (historyAcc) historyAcc.open = true;

            if (typeof window.syncSemuaTampilan === 'function') await window.syncSemuaTampilan();
            else await muatDaftarAset();
        } catch (err) {
            showToast('Gagal memproses transfer: ' + err.message, 'error');
        }
    });
}

async function batalkanMutasiTransfer(transferId, triggerBtn = null) {
    const tr = cachedTransfersList.find(item => String(item.id) === String(transferId));
    if (!tr) return;

    const amt = safeFloat(tr.amount);
    const fromLabel = tr.from_asset_name || 'Dompet Asal';
    const toLabel = tr.to_asset_name || 'Dompet Tujuan';

    const ok = await showConfirmDialog(
        `Batalkan mutasi Rp ${amt.toLocaleString('id-ID')} (${fromLabel} → ${toLabel})?
Saldo akan dikembalikan ke ${fromLabel} dan dikurangi dari ${toLabel}.`,
        'Batalkan Mutasi Transfer',
        'Batalkan & Kembalikan'
    );
    if (!ok) return;

    await runWithLock(`reverse-transfer-${transferId}`, triggerBtn, async () => {
        try {
            await getCurrentUserId();
            const { error } = await supabaseClient.rpc('rpc_reverse_asset_transfer', { p_transfer_id: transferId });
            if (error) throw error;

            showToast('Mutasi transfer dibatalkan & saldo dikembalikan.', 'success');
            if (typeof window.syncSemuaTampilan === 'function') await window.syncSemuaTampilan();
            else await muatDaftarAset();
        } catch (err) {
            showToast('Gagal membatalkan mutasi: ' + err.message, 'error');
        }
    });
}

async function muatDaftarAset() {
    try {
        const userId = await getCurrentUserId();
        const { data, error } = await supabaseClient
            .from('assets')
            .select('*')
            .eq('user_id', userId)
            .order('created_at', { ascending: true });
        if (error) throw error;

        cachedAssetsList = data || [];
        renderListAset();
        syncTransferAssetDropdowns();
        await muatRiwayatTransfer();
    } catch (err) {
        console.error('Gagal memuat daftar dompet:', err);
    }
}
window.muatDaftarAset = muatDaftarAset;

async function ubahSaldoAsetManual(assetId, namaAset, saldoLama, triggerBtn = null, oldGrams = 0, oldPrice = 0) {
    if (oldGrams > 0) {
        const inpGrams = await showPromptDialog(
            `Berat emas terbaru untuk ${namaAset} (saat ini ${oldGrams.toLocaleString('id-ID')} gr):`,
            String(oldGrams).replace('.', ','),
            `Edit Berat Emas (${namaAset})`
        );
        if (inpGrams === null) return;
        const newGrams = safeFloat(inpGrams);
        if (newGrams <= 0) return showToast('Berat gramasi harus lebih dari 0.', 'warning');

        const inpPrice = await showPromptDialog(
            `Harga emas per gram saat ini untuk ${namaAset} (saat ini Rp ${oldPrice.toLocaleString('id-ID')}/gr):`,
            String(oldPrice),
            `Update Harga Emas / Gram`
        );
        if (inpPrice === null) return;
        const newPrice = safeFloat(inpPrice);
        if (newPrice <= 0) return showToast('Harga per gram harus lebih dari Rp 0.', 'warning');

        const newTotalBalance = Math.round(newGrams * newPrice);

        await runWithLock(`edit-asset-${assetId}`, triggerBtn, async () => {
            try {
                const userId = await getCurrentUserId();
                const { error } = await supabaseClient
                    .from('assets')
                    .update({
                        gold_grams: newGrams,
                        gold_price_per_gram: newPrice,
                        balance: newTotalBalance,
                        updated_at: new Date().toISOString()
                    })
                    .eq('id', assetId)
                    .eq('user_id', userId);
                if (error) throw error;

                showToast(`${namaAset} diperbarui: ${newGrams} gr × Rp ${newPrice.toLocaleString('id-ID')} = Rp ${newTotalBalance.toLocaleString('id-ID')}`, 'success');
                if (typeof window.syncSemuaTampilan === 'function') await window.syncSemuaTampilan();
                else await muatDaftarAset();
            } catch (err) {
                showToast('Gagal memperbarui aset emas: ' + err.message, 'error');
            }
        });
        return;
    }

    const input = await showPromptDialog(
        `Masukkan saldo terbaru untuk ${namaAset} (saat ini Rp ${Number(saldoLama).toLocaleString('id-ID')}):`,
        'Contoh: 1500000',
        `Perbarui Saldo ${namaAset}`
    );
    if (input === null) return;
    if (input.trim() === '' || !/[0-9]/.test(input)) {
        return showToast('Masukkan nominal saldo yang valid.', 'warning');
    }
    const saldoBaru = safeFloat(input);

    await runWithLock(`edit-asset-${assetId}`, triggerBtn, async () => {
        try {
            const userId = await getCurrentUserId();
            const { error } = await supabaseClient
                .from('assets')
                .update({ balance: saldoBaru, updated_at: new Date().toISOString() })
                .eq('id', assetId)
                .eq('user_id', userId);
            if (error) throw error;

            showToast(`Saldo ${namaAset} diperbarui.`, 'success');
            if (typeof window.syncSemuaTampilan === 'function') await window.syncSemuaTampilan();
            else await muatDaftarAset();
        } catch (err) {
            showToast('Gagal memperbarui saldo: ' + err.message, 'error');
        }
    });
}
window.ubahSaldoAsetManual = ubahSaldoAsetManual;

async function hapusAset(assetId, namaAset, triggerBtn = null) {
    const ok = await showConfirmDialog(
        `Hapus dompet "${namaAset}"?
Catatan transaksi historis yang pernah memakai dompet ini tetap tersimpan.`,
        'Hapus Dompet',
        'Hapus'
    );
    if (!ok) return;

    await runWithLock(`delete-asset-${assetId}`, triggerBtn, async () => {
        try {
            const userId = await getCurrentUserId();
            const { error } = await supabaseClient
                .from('assets')
                .delete()
                .eq('id', assetId)
                .eq('user_id', userId);
            if (error) throw error;

            showToast(`Dompet "${namaAset}" dihapus.`, 'success');
            if (typeof window.syncSemuaTampilan === 'function') await window.syncSemuaTampilan();
            else await muatDaftarAset();
        } catch (err) {
            showToast('Gagal menghapus dompet: ' + err.message, 'error');
        }
    });
}
window.hapusAset = hapusAset;

function toggleFormGramasiMode() {
    const typeEl = document.getElementById('assetType');
    const unitEl = document.getElementById('assetIsGramasi');
    const groupStd = document.getElementById('groupAssetStandardBalance');
    const groupUnit = document.getElementById('groupAssetGramMode');
    const panelGram = document.getElementById('panelInputGramasi');
    if (!typeEl) return;

    const isInvest = typeEl.value === 'Emas / Investasi';
    if (groupUnit) groupUnit.style.display = isInvest ? 'block' : 'none';

    const useGram = isInvest && (!unitEl || unitEl.value === 'gram');
    if (groupStd) groupStd.style.display = useGram ? 'none' : 'block';
    if (panelGram) panelGram.style.display = useGram ? 'block' : 'none';
}

function updatePreviewGoldTotal() {
    const g = safeFloat(document.getElementById('assetGrams')?.value);
    const p = safeFloat(document.getElementById('assetGoldPrice')?.value);
    const prevEl = document.getElementById('previewGoldTotalRp');
    if (prevEl) {
        const total = Math.round(g * p);
        prevEl.textContent = `Rp ${total.toLocaleString('id-ID')}`;
    }
}

function initThemeMode() {
    const savedTheme = localStorage.getItem('domptTheme') || localStorage.getItem('myMoneyTheme') || 'light';
    const applyTheme = (theme) => {
        document.documentElement.setAttribute('data-theme', theme);
        const icon = document.getElementById('themeIcon');
        if (icon) icon.className = theme === 'dark' ? 'fa-solid fa-sun' : 'fa-solid fa-moon';
    };

    applyTheme(savedTheme);

    document.getElementById('btnToggleTheme')?.addEventListener('click', () => {
        const current = document.documentElement.getAttribute('data-theme') || 'light';
        const next = current === 'dark' ? 'light' : 'dark';
        localStorage.setItem('domptTheme', next);
        applyTheme(next);
        if (typeof window.updateDashboardBalance === 'function') window.updateDashboardBalance();
    });
}

function initAssetEvents() {
    initThemeMode();

    const tDateEl = document.getElementById('transferDate');
    if (tDateEl && !tDateEl.value) tDateEl.value = getTodayDateString();

    document.getElementById('assetType')?.addEventListener('change', toggleFormGramasiMode);
    document.getElementById('assetIsGramasi')?.addEventListener('change', toggleFormGramasiMode);
    document.getElementById('assetGrams')?.addEventListener('input', updatePreviewGoldTotal);
    document.getElementById('assetGoldPrice')?.addEventListener('input', updatePreviewGoldTotal);

    const assetEyeIcon = document.getElementById('assetEyeIcon');
    if (assetEyeIcon) assetEyeIcon.className = 'fa-solid fa-eye-slash';

    document.getElementById('listAsetContainer')?.addEventListener('click', (e) => {
        const btn = e.target.closest('button[data-asset-action]');
        if (!btn) return;
        const action = btn.dataset.assetAction;
        const id = btn.dataset.id;
        const name = btn.dataset.name || 'Dompet';
        if (action === 'quick-transfer' && id) {
            bukaFormTransferDariAset(id);
        } else if (action === 'edit' && id) {
            ubahSaldoAsetManual(
                id,
                name,
                parseFloat(btn.dataset.balance || '0'),
                btn,
                parseFloat(btn.dataset.grams || '0'),
                parseFloat(btn.dataset.price || '0')
            );
        } else if (action === 'delete' && id) {
            hapusAset(id, name, btn);
        }
    });

    document.getElementById('listRiwayatTransferContainer')?.addEventListener('click', (e) => {
        const btn = e.target.closest('button[data-transfer-action="delete"]');
        if (!btn) return;
        const id = btn.dataset.id;
        if (id) batalkanMutasiTransfer(id, btn);
    });

    document.getElementById('transferFromAsset')?.addEventListener('change', updateTransferSourceHint);
    document.getElementById('transferToAsset')?.addEventListener('change', enforceDistinctTransferTargets);

    document.getElementById('btnSwapTransferAssets')?.addEventListener('click', () => {
        const fromEl = document.getElementById('transferFromAsset');
        const toEl = document.getElementById('transferToAsset');
        if (!fromEl || !toEl) return;
        const temp = fromEl.value;
        fromEl.value = toEl.value;
        toEl.value = temp;
        updateTransferSourceHint();
    });

    document.getElementById('formTransferAset')?.addEventListener('submit', prosesTransferAntarAset);

    document.getElementById('assetFilterChips')?.addEventListener('click', (e) => {
        const btn = e.target.closest('button[data-filter]');
        if (!btn) return;
        activeAssetFilter = btn.dataset.filter;
        document.querySelectorAll('#assetFilterChips .pill-btn').forEach(b => b.classList.toggle('active', b === btn));
        renderListAset();
    });

    document.getElementById('btnToggleAssetEye')?.addEventListener('click', () => {
        isAssetBalanceHidden = !isAssetBalanceHidden;
        const icon = document.getElementById('assetEyeIcon');
        if (icon) icon.className = isAssetBalanceHidden ? 'fa-solid fa-eye-slash' : 'fa-solid fa-eye';
        renderListAset();
    });

    document.getElementById('formTambahAset')?.addEventListener('submit', async (e) => {
        e.preventDefault();
        const submitBtn = document.getElementById('btnSubmitAsset');
        const name = document.getElementById('assetName').value.trim();
        const asset_type = document.getElementById('assetType').value;
        const notes = document.getElementById('assetNotes').value.trim();
        if (!name) return showToast('Nama dompet wajib diisi.', 'warning');

        const isGramMode = asset_type === 'Emas / Investasi' && document.getElementById('assetIsGramasi')?.value === 'gram';
        let balance = 0;
        let gold_grams = 0;
        let gold_price_per_gram = 0;

        if (isGramMode) {
            gold_grams = safeFloat(document.getElementById('assetGrams')?.value);
            gold_price_per_gram = safeFloat(document.getElementById('assetGoldPrice')?.value);
            if (gold_grams <= 0 || gold_price_per_gram <= 0) {
                return showToast('Isi berat gram emas dan harga/gr saat ini.', 'warning');
            }
            balance = Math.round(gold_grams * gold_price_per_gram);
        } else {
            balance = safeFloat(document.getElementById('assetBalance')?.value);
        }

        await runWithLock('create-asset', submitBtn, async () => {
            try {
                const userId = await getCurrentUserId();
                const payload = { user_id: userId, name, asset_type, balance, notes };
                if (isGramMode) {
                    payload.gold_grams = gold_grams;
                    payload.gold_price_per_gram = gold_price_per_gram;
                }

                const { error } = await supabaseClient.from('assets').insert([payload]);
                if (error) throw error;

                document.getElementById('assetName').value = '';
                document.getElementById('assetBalance').value = '';
                document.getElementById('assetGrams').value = '';
                document.getElementById('assetGoldPrice').value = '';
                document.getElementById('assetNotes').value = '';
                updatePreviewGoldTotal();
                showToast(`Dompet "${name}" berhasil ditambahkan!`, 'success');

                if (typeof window.syncSemuaTampilan === 'function') await window.syncSemuaTampilan();
                else await muatDaftarAset();
            } catch (err) {
                showToast('Gagal menambah dompet: ' + err.message, 'error');
            }
        });
    });
}
window.initAssetEvents = initAssetEvents;
