// ==========================================================================
// DOMPT V2 — INCOME.JS (CATAT PEMASUKAN & PENGELUARAN)
// ==========================================================================

const EXPENSE_CATEGORIES = ['Makan & Minum', 'Transportasi', 'Belanja', 'Tagihan & Pulsa', 'Hiburan', 'Kesehatan', 'Lainnya'];
const INCOME_CATEGORIES = ['Gaji Bulanan', 'Bonus / THR', 'Freelance / Usaha', 'Hasil Investasi', 'Lainnya'];

function setTxType(type) {
    document.getElementById('txTypeInput').value = type;
    document.getElementById('txTabKeluar').classList.toggle('active', type === 'keluar');
    document.getElementById('txTabMasuk').classList.toggle('active', type === 'masuk');

    const catSel = document.getElementById('txCategorySelect');
    const list = type === 'masuk' ? INCOME_CATEGORIES : EXPENSE_CATEGORIES;
    catSel.innerHTML = `<option value="">Pilih Kategori</option>` +
        list.map((c) => `<option value="${c.toLowerCase()}">${c}</option>`).join('');
    if (typeof initCleanSelectPlaceholders === 'function') initCleanSelectPlaceholders();
}

function openTransactionModal(defaultType = 'keluar', preselectedWalletId = '') {
    populateAllWalletDropdowns();
    setTxType(defaultType);
    document.getElementById('txWalletSelect').value = preselectedWalletId || '';
    document.getElementById('txAmountInput').value = '';
    document.getElementById('txNoteInput').value = '';
    document.getElementById('txDateInput').value = getTodayWIB();
    if (typeof initCleanSelectPlaceholders === 'function') initCleanSelectPlaceholders();
    document.getElementById('modalTransaction').style.display = 'flex';
}

async function handleSaveTransaction(e) {
    e.preventDefault();
    if (!currentUser) return;

    const type = document.getElementById('txTypeInput').value;
    const walletId = document.getElementById('txWalletSelect').value;
    const category = document.getElementById('txCategorySelect').value || 'umum';
    const amount = Number(document.getElementById('txAmountInput').value) || 0;
    const date = document.getElementById('txDateInput').value || getTodayWIB();
    const note = document.getElementById('txNoteInput').value.trim();

    if (!walletId || amount <= 0) return showToast('Lengkapi kantong dan nominal.');

    const wallet = stateWallets.find((w) => String(w.id) === String(walletId));
    if (!wallet) return;

    const currentBal = Number(wallet.balance ?? wallet.saldo) || 0;
    const nextBal = type === 'masuk' ? currentBal + amount : currentBal - amount;

    try {
        const { error: txErr } = await supabaseClient.from('transactions').insert([{
            user_id: currentUser.id,
            wallet_id: walletId,
            type,
            category,
            amount,
            date,
            note
        }]);
        if (txErr) throw txErr;

        await supabaseClient.from('wallets').update({ balance: nextBal }).eq('id', walletId);

        closeModal('modalTransaction');
        showToast('Transaksi berhasil dicatat.');
        await loadAllAppData();
    } catch (err) {
        showToast(err.message || 'Gagal menyimpan transaksi.');
    }
}
