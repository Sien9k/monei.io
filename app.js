// ============================================================================
// DOMPT — APP.JS (CORE, KPI WIB, GRAFIK 7 HARI, RIWAYAT GABUNGAN & KALKULATOR)
// ============================================================================

const SUPABASE_URL = 'https://vegzeednaelfozoawsmu.supabase.co';
const SUPABASE_ANON_KEY = 'sb_publishable_g8_gHP4xhxALN9yKUosYwQ_jYbis5S7';
const supabaseClient = window.supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY);

let mapKategori = {};
let mapDompet = {};
let isBalanceHidden = true;
let authMode = 'login';
let chartKpiBarInstance = null;
let cachedCombinedHistory = [];
let activeHistoryFilterType = 'semua';

const activeLocks = new Set();
const stickyRequestKeys = new Map();

function escapeHtml(str) {
    return String(str ?? '')
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#39;');
}
window.escapeHtml = escapeHtml;

function safeFloat(val) {
    if (typeof val === 'number') return Number.isFinite(val) ? val : 0;
    const cleaned = String(val ?? '')
        .replace(/Rp/gi, '')
        .replace(/\s+/g, '')
        .replace(/\./g, '')
        .replace(/,/g, '.');
    const num = parseFloat(cleaned);
    return Number.isFinite(num) ? num : 0;
}
window.safeFloat = safeFloat;

function generateRequestKey(prefix = 'req') {
    const rand = (typeof crypto !== 'undefined' && crypto.randomUUID)
        ? crypto.randomUUID()
        : `${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
    return `${prefix}_${rand}`;
}
window.generateRequestKey = generateRequestKey;

function getStickyRequestKey(scope, signature) {
    const existing = stickyRequestKeys.get(scope);
    if (existing && existing.sig === signature) return existing.key;
    const key = generateRequestKey(scope);
    stickyRequestKeys.set(scope, { sig: signature, key });
    return key;
}
window.getStickyRequestKey = getStickyRequestKey;

function clearStickyRequestKey(scope) {
    stickyRequestKeys.delete(scope);
}
window.clearStickyRequestKey = clearStickyRequestKey;

async function runWithLock(lockKey, btnEl, asyncFn) {
    if (activeLocks.has(lockKey)) return;
    activeLocks.add(lockKey);
    const prevHtml = btnEl ? btnEl.innerHTML : '';
    if (btnEl) {
        btnEl.disabled = true;
        btnEl.style.opacity = '0.65';
    }
    try {
        return await asyncFn();
    } finally {
        activeLocks.delete(lockKey);
        if (btnEl) {
            btnEl.disabled = false;
            btnEl.style.opacity = '1';
            btnEl.innerHTML = prevHtml;
        }
    }
}
window.runWithLock = runWithLock;

function showToast(message, type = 'info') {
    const container = document.getElementById('toast-container');
    if (!container) return;
    const item = document.createElement('div');
    item.className = `toast-item ${type}`;
    item.textContent = message;
    container.appendChild(item);
    setTimeout(() => {
        item.style.opacity = '0';
        setTimeout(() => item.remove(), 250);
    }, 3200);
}
window.showToast = showToast;

function showConfirmDialog(message, title = 'Konfirmasi', okLabel = 'Ya, Lanjutkan') {
    return new Promise((resolve) => {
        const backdrop = document.getElementById('customDialogBackdrop');
        const titleEl = document.getElementById('customDialogTitle');
        const msgEl = document.getElementById('customDialogMessage');
        const okBtn = document.getElementById('customDialogOk');
        const cancelBtn = document.getElementById('customDialogCancel');
        if (!backdrop) return resolve(window.confirm(message));

        titleEl.textContent = title;
        msgEl.textContent = message;
        okBtn.textContent = okLabel;
        backdrop.style.display = 'flex';

        const cleanup = (result) => {
            backdrop.style.display = 'none';
            okBtn.onclick = null;
            cancelBtn.onclick = null;
            resolve(result);
        };
        okBtn.onclick = () => cleanup(true);
        cancelBtn.onclick = () => cleanup(false);
    });
}
window.showConfirmDialog = showConfirmDialog;

function getTanggalHariIni() {
    const now = new Date();
    const utcMs = now.getTime() + (now.getTimezoneOffset() * 60000);
    const wib = new Date(utcMs + (7 * 3600000));
    return `${wib.getFullYear()}-${String(wib.getMonth() + 1).padStart(2, '0')}-${String(wib.getDate()).padStart(2, '0')}`;
}
window.getTanggalHariIni = getTanggalHariIni;

function getRentangBulan(offsetMonths = 0) {
    const todayStr = getTanggalHariIni();
    const [y, m] = todayStr.split('-').map(Number);
    const first = new Date(y, (m - 1) + offsetMonths, 1);
    const last = new Date(first.getFullYear(), first.getMonth() + 1, 0);
    const fmt = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
    return { start: fmt(first), end: fmt(last) };
}
window.getRentangBulan = getRentangBulan;

function evaluateMathExpression(raw) {
    let expr = String(raw ?? '').trim().toLowerCase();
    if (!expr) return null;
    expr = expr
        .replace(/rp/g, '')
        .replace(/\s+/g, '')
        .replace(/×/g, '*')
        .replace(/÷/g, '/')
        .replace(/−/g, '-')
        .replace(/(\d+(?:[.,]\d+)*)(jt|k)/g, (_, num, unit) => {
            // "1.500" = seribu lima ratus, "1.5" / "1,5" = satu setengah
            let n;
            if (num.includes(',')) n = num.replace(/\./g, '').replace(',', '.');
            else if (/^\d{1,3}(\.\d{3})+$/.test(num)) n = num.replace(/\./g, '');
            else n = num;
            n = String(Number(n)).replace('.', ',');
            return `(${n}*${unit === 'jt' ? 1000000 : 1000})`;
        });

    if (!/[+\-*/()]/.test(expr)) {
        const val = safeFloat(expr);
        return val >= 0 ? val : null;
    }

    const sanitized = expr.replace(/\./g, '').replace(/,/g, '.');
    if (!/^[0-9+\-*/().]+$/.test(sanitized)) return null;

    try {
        const res = Function(`"use strict"; return (${sanitized});`)();
        if (typeof res === 'number' && Number.isFinite(res) && res >= 0) {
            return Math.round(res);
        }
    } catch (_) {}
    return null;
}

function formatRupiahRealtime(inputEl) {
    if (!inputEl) return;
    const raw = inputEl.value;
    // jangan format saat sedang mengetik rumus, "k", "jt", atau desimal koma
    if (/[+\-*/×÷−(),kjt]/i.test(raw)) return;
    const digits = raw.replace(/\D/g, '');
    if (!digits) {
        inputEl.value = '';
        return;
    }
    inputEl.value = parseInt(digits, 10).toLocaleString('id-ID');
}
window.formatRupiahRealtime = formatRupiahRealtime;

function hitungOtomatis(inputEl) {
    if (!inputEl) return;
    const val = evaluateMathExpression(inputEl.value);
    if (val !== null) {
        inputEl.value = val > 0 ? val.toLocaleString('id-ID') : '';
    }
}
window.hitungOtomatis = hitungOtomatis;

// Keypad hanya di HP/tablet (layar sentuh). Di PC pakai keyboard biasa.
function initCalcKeypad() {
    // Enter di keyboard: hitung rumus sebelum form diproses
    document.addEventListener('submit', (e) => {
        e.target.querySelectorAll?.('.calc-input').forEach(hitungOtomatis);
    }, true);
    document.addEventListener('input', (e) => {
        if (!e.target.classList?.contains('calc-input')) return;
        // jangan format saat titik mungkin dipakai sebagai desimal ("1.5jt")
        if (e.inputType?.startsWith('insert') && /\.\d{0,2}$/.test(e.target.value)) return;
        formatRupiahRealtime(e.target);
    });
    document.addEventListener('focusout', (e) => {
        if (e.target.classList?.contains('calc-input')) hitungOtomatis(e.target);
    });

    if (!window.matchMedia('(hover: none) and (pointer: coarse)').matches) return;

    document.querySelectorAll('.calc-input').forEach(i => i.setAttribute('inputmode', 'none'));
    const pad = document.createElement('div');
    pad.id = 'calcKeypad';
    pad.className = 'keypad';
    const keys = ['C', '÷', '×', '⌫', '7', '8', '9', '−', '4', '5', '6', '+', '1', '2', '3', '>', '0', '000', '.'];
    pad.innerHTML = keys.map(k => {
        const cls = k === '>' ? 'keypad-go' : /^[\d.]+$/.test(k) ? '' : 'keypad-op';
        return `<button type="button" class="${cls}" data-key="${k}">${k}</button>`;
    }).join('');
    document.body.appendChild(pad);

    let active = null;
    const close = () => { active = null; document.body.classList.remove('keypad-open'); };
    document.addEventListener('focusin', (e) => {
        if (!e.target.classList?.contains('calc-input')) return;   // ditutup lewat focusout, agar tombol tidak bergeser saat diketuk
        active = e.target;
        document.body.classList.add('keypad-open');
        setTimeout(() => active?.scrollIntoView({ block: 'center' }), 50);
    });
    document.addEventListener('focusout', () => {
        setTimeout(() => { if (!document.activeElement?.classList?.contains('calc-input')) close(); }, 350);
    });

    // cegah input kehilangan fokus saat tombol keypad ditekan
    pad.addEventListener('pointerdown', (e) => e.preventDefault());
    pad.addEventListener('mousedown', (e) => e.preventDefault());
    pad.addEventListener('click', (e) => {
        const key = e.target.closest('button')?.dataset.key;
        if (!key || !active) return;
        if (key === '>') { hitungOtomatis(active); active.blur(); return close(); }
        let v = active.value;
        if (key === 'C') v = '';
        else if (key === '⌫') v = v.slice(0, -1);
        else v += key === '.' ? ',' : key;
        active.value = v;
        // format ribuan hanya untuk angka murni
        if (/^[\d.]*$/.test(v)) formatRupiahRealtime(active);
    });
}

// Supabase membatasi jumlah baris per permintaan, jadi ambil bertahap sampai habis.
async function ambilSemua(buatQuery) {
    const semua = [];
    for (;;) {
        const { data, error } = await buatQuery().order('id').range(semua.length, semua.length + 999);
        if (error) return { data: null, error };
        if (!data?.length) return { data: semua, error: null };
        semua.push(...data);
    }
}
window.ambilSemua = ambilSemua;

async function getCurrentUserId() {
    const { data: { session } } = await supabaseClient.auth.getSession();
    if (!session || !session.user) throw new Error('Sesi berakhir, silakan login ulang.');
    return session.user.id;
}
window.getCurrentUserId = getCurrentUserId;

function showAuthStatus(msg, isError = false) {
    const box = document.getElementById('auth-status-box');
    if (!box) return;
    box.style.display = 'block';
    box.style.background = isError ? 'var(--semantic-red-soft)' : 'var(--tint-soft)';
    box.style.color = isError ? 'var(--semantic-red)' : 'var(--accent-primary)';
    box.textContent = msg;
}

function initAuthEvents() {
    document.getElementById('tabAuthLogin')?.addEventListener('click', () => {
        authMode = 'login';
        document.getElementById('tabAuthLogin').classList.add('active');
        document.getElementById('tabAuthRegister').classList.remove('active');
        document.getElementById('btnAuthSubmit').textContent = 'Masuk';
    });

    document.getElementById('tabAuthRegister')?.addEventListener('click', () => {
        authMode = 'register';
        document.getElementById('tabAuthRegister').classList.add('active');
        document.getElementById('tabAuthLogin').classList.remove('active');
        document.getElementById('btnAuthSubmit').textContent = 'Daftar Sekarang';
    });

    document.getElementById('btnTogglePassword')?.addEventListener('click', () => {
        const inp = document.getElementById('login-password');
        const icon = document.getElementById('pass-eye-icon');
        if (!inp) return;
        const isPass = inp.type === 'password';
        inp.type = isPass ? 'text' : 'password';
        if (icon) icon.className = isPass ? 'fa-solid fa-eye-slash' : 'fa-solid fa-eye';
    });

    document.getElementById('btnAuthSubmit')?.addEventListener('click', async () => {
        const email = document.getElementById('login-email')?.value.trim();
        const password = document.getElementById('login-password')?.value;
        if (!email || !password) return showAuthStatus('Email dan password wajib diisi.', true);

        const btn = document.getElementById('btnAuthSubmit');
        await runWithLock('auth-submit', btn, async () => {
            try {
                if (authMode === 'login') {
                    const { error } = await supabaseClient.auth.signInWithPassword({ email, password });
                    if (error) throw error;
                } else {
                    const { error } = await supabaseClient.auth.signUp({
                        email, password,
                        options: { emailRedirectTo: new URL('verified.html', window.location.href).href }
                    });
                    if (error) throw error;
                    showAuthStatus('Pendaftaran berhasil! Cek email Anda untuk verifikasi lalu silakan masuk.');
                }
            } catch (err) {
                showAuthStatus(err.message, true);
            }
        });
    });

    document.getElementById('btnForgotPassword')?.addEventListener('click', async () => {
        const email = document.getElementById('login-email')?.value.trim();
        if (!email) return showAuthStatus('Masukkan email Anda terlebih dahulu.', true);
        const { error } = await supabaseClient.auth.resetPasswordForEmail(email, {
            redirectTo: window.location.origin + window.location.pathname
        });
        if (error) showAuthStatus(error.message, true);
        else showAuthStatus('Link reset password telah dikirim ke email Anda.');
    });

    ['login-email', 'login-password'].forEach(id => {
        document.getElementById(id)?.addEventListener('keydown', (e) => {
            if (e.key === 'Enter') document.getElementById('btnAuthSubmit').click();
        });
    });

    document.getElementById('formPasswordBaru')?.addEventListener('submit', async (e) => {
        e.preventDefault();
        const input = document.getElementById('passwordBaru');
        if (input.value.length < 6) return showToast('Password minimal 6 karakter.', 'warning');
        await runWithLock('new-password', document.getElementById('btnSimpanPassword'), async () => {
            const { error } = await supabaseClient.auth.updateUser({ password: input.value });
            if (error) return showToast('Gagal mengganti password: ' + error.message, 'error');
            input.value = '';
            document.getElementById('modalPasswordBaru').style.display = 'none';
            showToast('Password berhasil diganti.', 'success');
        });
    });

    document.getElementById('btnLogout')?.addEventListener('click', async () => {
        await supabaseClient.auth.signOut();
    });
}

async function muatKategori() {
    try {
        const userId = await getCurrentUserId();
        const { data, error } = await supabaseClient
            .from('categories')
            .select('*')
            .eq('user_id', userId)
            .order('name', { ascending: true });
        if (error) throw error;

        mapKategori = {};
        (data || []).forEach(c => { mapKategori[c.id] = c.name; });

        const targetIds = ['kategori', 'editTxKategori', 'pocketCategorySelect', 'hapusKategoriPilihan'];
        targetIds.forEach(selId => {
            const el = document.getElementById(selId);
            if (!el) return;
            let html = '<option value="">Pilih Kategori</option>';
            (data || []).forEach(c => {
                html += `<option value="${escapeHtml(c.id)}">${escapeHtml(c.name)}</option>`;
            });
            el.innerHTML = html;
        });

        const lapCat = document.getElementById('laporanKategori');
        if (lapCat) {
            let html = '<option value="Semua">Semua Kategori</option>';
            (data || []).forEach(c => {
                html += `<option value="${escapeHtml(c.id)}">${escapeHtml(c.name)}</option>`;
            });
            lapCat.innerHTML = html;
        }
    } catch (err) {
        console.error('Gagal memuat kategori:', err);
    }
}

async function muatDropdownDompet() {
    try {
        const userId = await getCurrentUserId();
        const { data, error } = await supabaseClient
            .from('assets')
            .select('*')
            .eq('user_id', userId)
            .order('created_at', { ascending: true });
        if (error) throw error;

        mapDompet = {};
        (data || []).forEach(a => {
            mapDompet[a.id] = {
                name: a.name,
                balance: safeFloat(a.balance),
                grup: a.grup || 'dompet',
                category_id: a.category_id || null
            };
        });

        const buildPocketOpts = (placeholder, semua = false) => {
            let html = `<option value="">${placeholder}</option>`;
            (data || []).filter(a => semua || a.grup !== 'aset').forEach(a => {
                html += `<option value="${escapeHtml(a.id)}">${escapeHtml(a.name)} (Rp\u00a0${safeFloat(a.balance).toLocaleString('id-ID')})</option>`;
            });
            return html;
        };

        const outSel = document.getElementById('dompetTransaksi');
        const inSel = document.getElementById('incomeDompetSelect');
        const editSel = document.getElementById('editTxDompet');

        if (outSel) outSel.innerHTML = buildPocketOpts('Pilih Dompet');
        if (inSel) inSel.innerHTML = buildPocketOpts('Pilih Dompet Tujuan');
        if (editSel) editSel.innerHTML = buildPocketOpts('Pilih Dompet', true);
    } catch (err) {
        console.error('Gagal memuat dropdown kantong:', err);
    }
}

async function updateDashboardBalance() {
    try {
        const userId = await getCurrentUserId();
        const todayStr = getTanggalHariIni();
        const [y, m, d] = todayStr.split('-').map(Number);

        const sevenDaysAgoDate = new Date(y, m - 1, d - 6);
        const sevenDaysAgoStr = `${sevenDaysAgoDate.getFullYear()}-${String(sevenDaysAgoDate.getMonth() + 1).padStart(2, '0')}-${String(sevenDaysAgoDate.getDate()).padStart(2, '0')}`;

        const assetsRes = await supabaseClient.from('assets').select('*').eq('user_id', userId);
        if (assetsRes.error) throw assetsRes.error;
        const dompet = (assetsRes.data || []).filter(p => p.grup !== 'aset');

        const dari = dompet.filter(window.punyaBudget)
            .map(p => String(p.bud_start).slice(0, 10))
            .concat(sevenDaysAgoStr).sort()[0];
        const txRes = await ambilSemua(() => supabaseClient.from('transactions').select('asset_id, amount, transaction_date')
            .eq('user_id', userId).gte('transaction_date', dari).lte('transaction_date', todayStr));
        if (txRes.error) throw txRes.error;
        const semuaTx = txRes.data || [];

        const budgets = dompet.map(p => ({ id: String(p.id), b: window.infoBudget(p, semuaTx) })).filter(x => x.b);
        const ids = new Set(budgets.map(x => x.id));
        // tanpa budget aktif, KPI menghitung semua dompet
        const txs7 = semuaTx.filter(t => String(t.transaction_date).slice(0, 10) >= sevenDaysAgoStr
            && (ids.size === 0 || ids.has(String(t.asset_id))));

        const tgl = (t) => String(t.transaction_date).substring(0, 10);
        const pengeluaranHariIni = txs7.filter(t => tgl(t) === todayStr).reduce((s, t) => s + safeFloat(t.amount), 0);
        const total7Hari = txs7.reduce((s, t) => s + safeFloat(t.amount), 0);
        const rataRata7Hari = Math.round(total7Hari / 7);
        // jatah hari ini = (sisa + yang sudah dipakai hari ini) / sisa hari
        const batasAmanHarian = Math.round(budgets.reduce((s, x) => {
            const hariIni = semuaTx.filter(t => String(t.asset_id) === x.id && tgl(t) === todayStr).reduce((a, t) => a + safeFloat(t.amount), 0);
            return s + (x.b.remaining + hariIni) / x.b.daysLeft;
        }, 0));

        const saldoDompet = dompet.reduce((s, p) => s + window.getEffectiveAssetBalance(p), 0);
        const totalBudget = budgets.reduce((s, x) => s + x.b.amount, 0);
        const terpakai = budgets.reduce((s, x) => s + x.b.spent, 0);
        const sisaBudget = budgets.reduce((s, x) => s + x.b.remaining, 0);
        const bebas = saldoDompet - budgets.reduce((s, x) => s + x.b.reserved, 0);
        const terpakaiPct = totalBudget > 0 ? Math.min(100, Math.round((terpakai / totalBudget) * 100)) : 0;
        const sisaPct = totalBudget > 0 ? 100 - terpakaiPct : 0;
        const rp = (n) => `Rp\u00a0${Math.round(n).toLocaleString('id-ID')}`;

        document.getElementById('total-balance').textContent = rp(saldoDompet);
        document.getElementById('total-modal-info').textContent = totalBudget ? `Sisa ${rp(sisaBudget)} dari ${rp(totalBudget)}` : 'Belum ada budget aktif';
        document.getElementById('total-persen-info').textContent = `Tersisa ${sisaPct}%`;
        const fillEl = document.getElementById('total-progress-fill');
        fillEl.style.width = `${sisaPct}%`;
        fillEl.style.background = sisaPct <= 10 ? 'var(--semantic-red)' : sisaPct <= 25 ? 'var(--yellow)' : 'var(--accent-primary)';
        document.getElementById('period-info').textContent = `Saldo bebas (di luar budget): ${rp(bebas)}`;

        const todayEl = document.getElementById('kpiTodaySpent');
        if (todayEl) todayEl.textContent = `Rp\u00a0${pengeluaranHariIni.toLocaleString('id-ID')}`;
        const safeEl = document.getElementById('kpiSafeDaily');
        if (safeEl) safeEl.textContent = `Rp\u00a0${batasAmanHarian.toLocaleString('id-ID')}`;
        const daysSubEl = document.getElementById('kpiDaysLeftSub');
        if (daysSubEl) daysSubEl.textContent = budgets.length ? 'Dari budget' : 'Belum ada budget';
        const avgEl = document.getElementById('kpiAvg7Days');
        if (avgEl) avgEl.textContent = `Rp\u00a0${rataRata7Hari.toLocaleString('id-ID')}`;
        const tot7El = document.getElementById('kpi7DaysTotal');
        if (tot7El) tot7El.textContent = `7 Hr: Rp\u00a0${total7Hari.toLocaleString('id-ID')}`;

        const badgeEl = document.getElementById('kpiHealthBadge');
        if (badgeEl) {
            if (pengeluaranHariIni > batasAmanHarian && batasAmanHarian > 0) {
                badgeEl.textContent = 'Melebihi Batas';
                badgeEl.style.background = 'var(--semantic-amber-soft)';
                badgeEl.style.color = 'var(--semantic-amber)';
            } else {
                badgeEl.textContent = 'Aman';
                badgeEl.style.background = 'var(--tint-soft)';
                badgeEl.style.color = 'var(--accent-primary)';
            }
        }

        terapkanSensorSaldo();
        renderGrafik7HariDenganGarisBatas(txs7, batasAmanHarian);
    } catch (err) {
        console.error('Gagal update dashboard:', err);
    }
}
window.updateDashboardBalance = updateDashboardBalance;

function terapkanSensorSaldo() {
    ['total-balance', 'period-info', 'total-modal-info'].forEach(id => {
        document.getElementById(id)?.classList.toggle('hidden-amount', isBalanceHidden);
    });
}

function renderGrafik7HariDenganGarisBatas(txs7, batasAmanHarian) {
    const canvas = document.getElementById('chartKpiBarCanvas');
    if (!canvas || typeof Chart === 'undefined') return;

    const todayStr = getTanggalHariIni();
    const [y, m, d] = todayStr.split('-').map(Number);
    const labels = [];
    const values = [];
    const dayNames = ['Min', 'Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab'];

    for (let i = 6; i >= 0; i--) {
        const dt = new Date(y, m - 1, d - i);
        const key = `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}-${String(dt.getDate()).padStart(2, '0')}`;
        labels.push(dayNames[dt.getDay()]);
        const sumDay = txs7
            .filter(t => String(t.transaction_date).substring(0, 10) === key)
            .reduce((s, t) => s + safeFloat(t.amount), 0);
        values.push(sumDay);
    }

    const limitLineData = labels.map(() => batasAmanHarian);
    const barColors = values.map(v => (batasAmanHarian > 0 && v > batasAmanHarian) ? '#F2B705' : '#0E8CA3');

    if (chartKpiBarInstance) chartKpiBarInstance.destroy();
    chartKpiBarInstance = new Chart(canvas, {
        data: {
            labels,
            datasets: [
                {
                    type: 'bar',
                    label: 'Pengeluaran',
                    data: values,
                    backgroundColor: barColors,
                    borderRadius: 8,
                    barThickness: 18
                },
                {
                    type: 'line',
                    label: 'Batas Aman',
                    data: limitLineData,
                    borderColor: '#E09F00',
                    borderWidth: 1.5,
                    borderDash: [4, 4],
                    pointRadius: 0,
                    fill: false
                }
            ]
        },
        options: {
            responsive: true,
            maintainAspectRatio: false,
            plugins: { legend: { display: false } },
            scales: {
                x: { grid: { display: false }, ticks: { font: { size: 11, weight: '600' } } },
                y: { display: false, beginAtZero: true }
            }
        }
    });

    const summaryEl = document.getElementById('kpi7DaysSummary');
    if (summaryEl) {
        summaryEl.textContent = batasAmanHarian > 0
            ? `Garis putus-putus merah menunjukkan batas aman Rp\u00a0${batasAmanHarian.toLocaleString('id-ID')}/hari.`
            : 'Atur budget di salah satu dompet untuk mengaktifkan batas aman harian.';
    }
}

async function muatMiniTransaksiHariIni() {
    const container = document.getElementById('miniListHariIni');
    if (!container) return;

    try {
        const userId = await getCurrentUserId();
        const todayStr = getTanggalHariIni();
        const { data, error } = await supabaseClient
            .from('transactions')
            .select('*')
            .eq('user_id', userId)
            .eq('transaction_date', todayStr)
            .order('created_at', { ascending: false });
        if (error) throw error;

        if (!data || data.length === 0) {
            container.innerHTML = `<p style="font-size:0.8125rem; color:var(--text-secondary); text-align:center; padding:12px 0;">Belum ada pengeluaran hari ini.</p>`;
            return;
        }

        container.innerHTML = data.map(tx => {
            const catName = escapeHtml(mapKategori[tx.category_id] || 'Umum');
            const pocketName = escapeHtml(mapDompet[tx.asset_id]?.name || 'Dompet');
            const noteText = tx.notes ? ` • ${escapeHtml(tx.notes)}` : '';
            return `
                <div class="tx-row-item">
                    <div style="min-width:0; flex:1;">
                        <div style="font-size:0.85rem; font-weight:700;">${catName}${noteText}</div>
                        <div style="font-size:0.75rem; color:var(--text-secondary);">${pocketName}</div>
                    </div>
                    <strong style="font-size:0.85rem; color:var(--semantic-red); font-variant-numeric:tabular-nums;">-Rp\u00a0${safeFloat(tx.amount).toLocaleString('id-ID')}</strong>
                </div>
            `;
        }).join('');
    } catch (err) {
        console.error(err);
    }
}

async function muatRiwayatGabungan() {
    const container = document.getElementById('listRiwayatContainer');
    if (!container) return;

    const startInput = document.getElementById('filterTanggalMulai');
    const endInput = document.getElementById('filterTanggalAkhir');
    if (!startInput.value || !endInput.value) {
        const range = getRentangBulan(0);
        startInput.value = range.start;
        endInput.value = range.end;
    }

    const startDate = startInput.value;
    const endDate = endInput.value;

    try {
        const userId = await getCurrentUserId();
        const [txRes, incRes, payRes, trfRes, debtsRes] = await Promise.all([
            ambilSemua(() => supabaseClient.from('transactions').select('*').eq('user_id', userId).gte('transaction_date', startDate).lte('transaction_date', endDate)),
            ambilSemua(() => supabaseClient.from('incomes').select('*').eq('user_id', userId).gte('income_date', startDate).lte('income_date', endDate)),
            ambilSemua(() => supabaseClient.from('debt_payments').select('*').eq('user_id', userId).gte('paid_on', startDate).lte('paid_on', endDate)),
            ambilSemua(() => supabaseClient.from('asset_transfers').select('*').eq('user_id', userId).gte('transfer_date', startDate).lte('transfer_date', endDate)),
            supabaseClient.from('debts').select('id, name, direction').eq('user_id', userId)
        ]);

        const failed = [txRes, incRes, payRes, trfRes, debtsRes].find(r => r.error);
        if (failed) throw failed.error;

        const debtMap = {};
        (debtsRes.data || []).forEach(d => { debtMap[d.id] = d; });

        const items = [];

        (txRes.data || []).forEach(t => {
            items.push({
                type: 'keluar',
                id: t.id,
                date: String(t.transaction_date).substring(0, 10),
                title: mapKategori[t.category_id] || 'Pengeluaran',
                subtitle: `${mapDompet[t.asset_id]?.name || 'Dompet'}${t.notes ? ' • ' + t.notes : ''}`,
                amount: safeFloat(t.amount),
                raw: t
            });
        });

        (incRes.data || []).forEach(inc => {
            items.push({
                type: 'masuk',
                id: inc.id,
                date: String(inc.income_date).substring(0, 10),
                title: inc.pocket_name || 'Uang Masuk',
                subtitle: `${mapDompet[inc.asset_id]?.name || 'Dompet'}${inc.notes ? ' • ' + inc.notes : ''}`,
                amount: safeFloat(inc.amount),
                raw: inc
            });
        });

        (payRes.data || []).forEach(p => {
            const dInfo = debtMap[p.debt_id];
            const isHutang = dInfo?.direction === 'hutang';
            items.push({
                type: 'hutang',
                id: p.id,
                date: String(p.paid_on).substring(0, 10),
                title: `${isHutang ? 'Bayar Hutang' : 'Terima Piutang'}: ${dInfo?.name || ''}`,
                subtitle: mapDompet[p.asset_id]?.name || 'Dompet',
                amount: safeFloat(p.amount),
                isNegative: isHutang,
                raw: p
            });
        });

        (trfRes.data || []).forEach(tr => {
            const fromName = mapDompet[tr.from_asset_id]?.name || 'Asal';
            const toName = mapDompet[tr.to_asset_id]?.name || 'Tujuan';
            items.push({
                type: 'transfer',
                id: tr.id,
                date: String(tr.transfer_date).substring(0, 10),
                title: `Pindah: ${fromName} → ${toName}`,
                subtitle: tr.notes || 'Transfer antar kantong',
                amount: safeFloat(tr.amount),
                raw: tr
            });
        });

        items.sort((a, b) => b.date.localeCompare(a.date));
        cachedCombinedHistory = items;
        renderFilteredHistory();
    } catch (err) {
        console.error('Gagal memuat riwayat gabungan:', err);
        showToast('Gagal memuat riwayat: ' + err.message, 'error');
    }
}

function renderFilteredHistory() {
    const container = document.getElementById('listRiwayatContainer');
    const countEl = document.getElementById('infoJumlahTransaksi');
    const totalEl = document.getElementById('infoTotalRiwayat');
    const keyword = (document.getElementById('searchRiwayatInput')?.value || '').trim().toLowerCase();
    if (!container) return;

    const filtered = cachedCombinedHistory.filter(item => {
        if (activeHistoryFilterType !== 'semua' && item.type !== activeHistoryFilterType) return false;
        if (keyword) {
            const hay = `${item.title} ${item.subtitle} ${item.date}`.toLowerCase();
            if (!hay.includes(keyword)) return false;
        }
        return true;
    });

    const totalKeluar = filtered
        .filter(i => i.type === 'keluar')
        .reduce((s, i) => s + i.amount, 0);

    if (countEl) countEl.textContent = `${filtered.length} aktivitas`;
    if (totalEl) totalEl.textContent = `Keluar: Rp\u00a0${totalKeluar.toLocaleString('id-ID')}`;

    if (filtered.length === 0) {
        container.innerHTML = `<p style="font-size:0.8125rem; color:var(--text-secondary); text-align:center; padding:18px 0;">Tidak ada aktivitas yang cocok.</p>`;
        return;
    }

    const hariIni = getTanggalHariIni();
    const kemarin = tambahHari(hariIni, -1);
    let hari = '';
    container.innerHTML = filtered.map(item => {
        let judul = '';
        if (item.date !== hari) {
            hari = item.date;
            const label = hari === hariIni ? 'Hari ini' : hari === kemarin ? 'Kemarin' : tglPendek(hari);
            judul = `<div class="hari-judul">${label}</div>`;
        }
        let sign = '-', color = 'var(--semantic-red)';
        if (item.type === 'masuk' || (item.type === 'hutang' && !item.isNegative)) { sign = '+'; color = 'var(--accent-primary)'; }
        else if (item.type === 'transfer') { sign = '↔ '; color = 'var(--text-secondary)'; }
        const bisaEdit = item.type === 'keluar' || item.type === 'masuk';
        const tag = bisaEdit ? 'button' : 'div';
        return `${judul}
            <${tag} class="tx-row-item${bisaEdit ? ' tx-tap' : ''}"${bisaEdit ? ` type="button" ${item.type === 'masuk' ? 'data-inc-edit' : 'data-tx-edit'}="${escapeHtml(item.id)}"` : ''}>
                <span style="min-width:0; flex:1;">
                    <span style="display:block; font-size:0.85rem; font-weight:700;">${escapeHtml(item.title)}</span>
                    <span style="display:block; font-size:0.74rem; color:var(--text-secondary);">${escapeHtml(item.subtitle)}</span>
                </span>
                <strong style="font-size:0.85rem; color:${color}; font-variant-numeric:tabular-nums; white-space:nowrap;">${sign}Rp\u00a0${item.amount.toLocaleString('id-ID')}</strong>
            </${tag}>`;
    }).join('');
}

async function eksporLaporan(format) {
    const startDate = document.getElementById('pdfStartDate')?.value || getRentangBulan(0).start;
    const endDate = document.getElementById('pdfEndDate')?.value || getRentangBulan(0).end;
    const catFilter = document.getElementById('laporanKategori')?.value || 'Semua';

    try {
        const userId = await getCurrentUserId();
        const { data, error } = await ambilSemua(() => {
            let query = supabaseClient
                .from('transactions')
                .select('*')
                .eq('user_id', userId)
                .gte('transaction_date', startDate)
                .lte('transaction_date', endDate)
                .order('transaction_date', { ascending: true });
            if (catFilter !== 'Semua') query = query.eq('category_id', catFilter);
            return query;
        });
        if (error) throw error;

        const rows = (data || []).map((t, idx) => [
            idx + 1,
            String(t.transaction_date).substring(0, 10),
            mapKategori[t.category_id] || 'Umum',
            mapDompet[t.asset_id]?.name || 'Dompet',
            t.notes || '-',
            safeFloat(t.amount)
        ]);

        if (rows.length === 0) return showToast('Tidak ada data transaksi pada rentang tanggal ini.', 'warning');

        if (format === 'excel' && typeof XLSX !== 'undefined') {
            const ws = XLSX.utils.aoa_to_sheet([
                ['No', 'Tanggal', 'Kategori', 'Dompet', 'Catatan', 'Nominal (Rp)'],
                ...rows
            ]);
            const wb = XLSX.utils.book_new();
            XLSX.utils.book_append_sheet(wb, ws, 'Laporan Pengeluaran');
            XLSX.writeFile(wb, `Dompt_Laporan_${startDate}_${endDate}.xlsx`);
            showToast('File Excel berhasil diunduh.', 'success');
        } else if (format === 'pdf' && window.jspdf) {
            const { jsPDF } = window.jspdf;
            const doc = new jsPDF();
            doc.setFontSize(14);
            doc.text(`Laporan Pengeluaran Dompt (${startDate} s/d ${endDate})`, 14, 16);
            doc.autoTable({
                startY: 22,
                head: [['No', 'Tanggal', 'Kategori', 'Dompet', 'Catatan', 'Nominal']],
                body: rows.map(r => [r[0], r[1], r[2], r[3], r[4], `Rp\u00a0${r[5].toLocaleString('id-ID')}`])
            });
            doc.save(`Dompt_Laporan_${startDate}_${endDate}.pdf`);
            showToast('File PDF berhasil diunduh.', 'success');
        }
    } catch (err) {
        showToast('Gagal mengekspor laporan: ' + err.message, 'error');
    }
}

// Kembalikan tampilan sebuah tab ke keadaan awal
function resetTampilan(tabId) {
    document.querySelectorAll('.app-section details').forEach(d => { d.open = false; });
    if (tabId === 'budget') document.querySelector('#assetFilterChips [data-filter="semua"]').click();
    if (tabId === 'hutang') document.querySelector('#debtFilterChips [data-debt-filter="aktif"]').click();
    if (tabId === 'riwayat') {
        ['searchRiwayatInput', 'filterTanggalMulai', 'filterTanggalAkhir'].forEach(id => { document.getElementById(id).value = ''; });
        activeHistoryFilterType = 'semua';
        document.querySelectorAll('#riwayatTypeChips .pill-btn').forEach(b => b.classList.toggle('active', b.dataset.rwType === 'semua'));
    }
    if (tabId === 'profil') ['laporanKategori', 'pdfStartDate', 'pdfEndDate'].forEach(id => {
        const el = document.getElementById(id);
        el.value = id === 'laporanKategori' ? 'Semua' : '';
    });
    window.scrollTo(0, 0);
}

function switchTab(tabId, navEl) {
    resetTampilan(tabId);
    document.querySelectorAll('.app-section').forEach(sec => sec.classList.remove('active'));
    const targetSec = document.getElementById(`section-${tabId}`);
    if (targetSec) targetSec.classList.add('active');

    document.querySelectorAll('#bottom-nav .nav-item').forEach(btn => btn.classList.remove('active'));
    if (navEl) navEl.classList.add('active');

    const heroCard = document.getElementById('home-hero-card');
    if (heroCard) heroCard.style.display = tabId === 'input' ? 'block' : 'none';

    if (tabId === 'budget') {
        if (typeof window.muatDaftarAset === 'function') window.muatDaftarAset();
    }
    if (tabId === 'hutang' && typeof window.muatDataHutang === 'function') window.muatDataHutang();
    if (tabId === 'riwayat') muatRiwayatGabungan();
}

function bukaModalCatat(mode = 'keluar') {
    const modal = document.getElementById('modalCatatTransaksi');
    if (!modal) return;
    // setiap dibuka atau ganti tab, isian kembali ke awal
    ['formTransaksi', 'formPemasukan', 'formCatatHutang'].forEach(id => document.getElementById(id).reset());
    document.getElementById('cdebtStart').value = getTanggalHariIni();
    const today = getTanggalHariIni();
    document.getElementById('tanggal').value = today;
    document.getElementById('incomeTanggal').value = today;

    [['keluar', 'tabCatatKeluar', 'formTransaksi'], ['masuk', 'tabCatatMasuk', 'formPemasukan'], ['hutang', 'tabCatatHutang', 'formCatatHutang']]
        .forEach(([m, tab, form]) => {
            document.getElementById(tab).classList.toggle('active', m === mode);
            document.getElementById(form).style.display = m === mode ? 'block' : 'none';
        });
    modal.style.display = 'flex';
}

async function syncSemuaTampilan() {
    await muatKategori();
    await muatDropdownDompet();
    await updateDashboardBalance();
    await muatMiniTransaksiHariIni();
    if (typeof window.muatDaftarAset === 'function') await window.muatDaftarAset();
    if (typeof window.muatDataHutang === 'function') await window.muatDataHutang();
    await muatRiwayatGabungan();
}
window.syncSemuaTampilan = syncSemuaTampilan;

function bindEvents() {
    document.querySelectorAll('#bottom-nav .nav-item').forEach(btn => {
        btn.addEventListener('click', () => switchTab(btn.dataset.tab, btn));
    });

    document.getElementById('btnOpenProfilAvatar')?.addEventListener('click', () => switchTab('profil', null));
    document.getElementById('btnNavCatat')?.addEventListener('click', () => bukaModalCatat('keluar'));
    document.getElementById('btnTutupCatat')?.addEventListener('click', () => {
        document.getElementById('modalCatatTransaksi').style.display = 'none';
    });

    document.getElementById('tabCatatKeluar')?.addEventListener('click', () => bukaModalCatat('keluar'));
    document.getElementById('tabCatatMasuk')?.addEventListener('click', () => bukaModalCatat('masuk'));

    document.getElementById('tabCatatHutang')?.addEventListener('click', () => bukaModalCatat('hutang'));

    document.getElementById('qaCatatKeluar')?.addEventListener('click', () => bukaModalCatat('keluar'));
    document.getElementById('qaCatatMasuk')?.addEventListener('click', () => bukaModalCatat('masuk'));
    document.getElementById('qaIsiBudget')?.addEventListener('click', () => {
        if (typeof window.bukaModalIsiBudget === 'function') window.bukaModalIsiBudget('');
    });
    document.getElementById('qaPindahSaldo')?.addEventListener('click', () => {
        document.getElementById('formTransferAset').reset();
        document.getElementById('transferDate').value = getTanggalHariIni();
        document.getElementById('modalTransferDompet').style.display = 'flex';
    });
    document.getElementById('btnShortcutRiwayat')?.addEventListener('click', () => {
        const navRw = document.querySelector('#bottom-nav .nav-item[data-tab="riwayat"]');
        switchTab('riwayat', navRw);
    });

    document.getElementById('btnToggleTheme')?.addEventListener('click', () => {
        const isDark = document.body.classList.toggle('dark-mode');
        localStorage.setItem('domptTheme', isDark ? 'dark' : 'light');
        const icon = document.getElementById('themeIcon');
        if (icon) icon.className = isDark ? 'fa-solid fa-sun' : 'fa-solid fa-moon';
    });

    document.getElementById('btnToggleBalance')?.addEventListener('click', () => {
        isBalanceHidden = !isBalanceHidden;
        terapkanSensorSaldo();
        const icon = document.getElementById('eye-icon');
        if (icon) icon.className = isBalanceHidden ? 'fa-solid fa-eye-slash' : 'fa-solid fa-eye';
    });

    document.getElementById('dompetTransaksi')?.addEventListener('change', (e) => {
        const selectedId = e.target.value || '';
        const pockets = typeof window.getCachedPockets === 'function' ? window.getCachedPockets() : [];
        const chosen = pockets.find(p => String(p.id) === String(selectedId));
        if (chosen && chosen.category_id) {
            const katEl = document.getElementById('kategori');
            if (katEl) katEl.value = chosen.category_id;
        }
    });

    document.getElementById('formTransaksi')?.addEventListener('submit', async (e) => {
        e.preventDefault();
        const submitBtn = document.getElementById('btnSubmitExpense');
        const amount = safeFloat(document.getElementById('nominal').value);
        const tanggal = document.getElementById('tanggal').value || getTanggalHariIni();
        const kategori = document.getElementById('kategori').value;
        const assetId = document.getElementById('dompetTransaksi')?.value || null;
        const catatan = document.getElementById('catatan').value.trim();

        if (!amount || amount <= 0) return showToast('Nominal tidak boleh nol.', 'warning');
        if (!assetId) return showToast('Pilih dompet sumber pengeluaran.', 'warning');
        if (!kategori) return showToast('Pilih kategori pengeluaran.', 'warning');

        if (mapDompet[assetId] && amount > mapDompet[assetId].balance) {
            return showToast(
                `Saldo dompet "${mapDompet[assetId].name}" tidak cukup (tersedia Rp\u00a0${mapDompet[assetId].balance.toLocaleString('id-ID')}).`,
                'error'
            );
        }

        const sig = `${amount}|${kategori}|${tanggal}|${assetId}|${catatan}`;
        const reqKey = getStickyRequestKey('exp', sig);

        await runWithLock('create-expense', submitBtn, async () => {
            try {
                await getCurrentUserId();
                const { error } = await supabaseClient.rpc('rpc_create_expense', {
                    p_amount: amount,
                    p_category_id: kategori,
                    p_transaction_date: tanggal,
                    p_asset_id: assetId,
                    p_notes: catatan,
                    p_request_key: reqKey
                });
                if (error) throw error;

                clearStickyRequestKey('exp');
                document.getElementById('nominal').value = '';
                document.getElementById('catatan').value = '';
                document.getElementById('modalCatatTransaksi').style.display = 'none';
                showToast(`Pengeluaran Rp\u00a0${amount.toLocaleString('id-ID')} tersimpan!`, 'success');
                await syncSemuaTampilan();
            } catch (err) {
                showToast('Gagal menyimpan: ' + err.message, 'error');
            }
        });
    });

    document.getElementById('formPemasukan')?.addEventListener('submit', async (e) => {
        e.preventDefault();
        const submitBtn = document.getElementById('btnSubmitIncome');
        const amount = safeFloat(document.getElementById('incomeNominal').value);
        const assetId = document.getElementById('incomeDompetSelect').value;
        const pocketName = document.getElementById('incomePocketSelect').value.trim() || 'Pemasukan';
        const incomeDate = document.getElementById('incomeTanggal').value || getTanggalHariIni();
        const notes = document.getElementById('incomeCatatan').value.trim();

        if (!amount || amount <= 0) return showToast('Nominal masuk harus lebih dari 0.', 'warning');
        if (!assetId) return showToast('Pilih dompet tujuan.', 'warning');

        const sig = `${amount}|${assetId}|${pocketName}|${incomeDate}|${notes}`;
        const reqKey = getStickyRequestKey('inc', sig);

        await runWithLock('create-income', submitBtn, async () => {
            try {
                await getCurrentUserId();
                const { error } = await supabaseClient.rpc('rpc_create_income', {
                    p_amount: amount,
                    p_pocket_name: pocketName,
                    p_income_date: incomeDate,
                    p_asset_id: assetId,
                    p_notes: notes,
                    p_request_key: reqKey
                });
                if (error) throw error;

                clearStickyRequestKey('inc');
                document.getElementById('incomeNominal').value = '';
                document.getElementById('incomeCatatan').value = '';
                document.getElementById('modalCatatTransaksi').style.display = 'none';
                showToast(`Pemasukan Rp\u00a0${amount.toLocaleString('id-ID')} tersimpan!`, 'success');
                await syncSemuaTampilan();
            } catch (err) {
                showToast('Gagal menyimpan pemasukan: ' + err.message, 'error');
            }
        });
    });

    document.getElementById('searchRiwayatInput')?.addEventListener('input', renderFilteredHistory);
    document.getElementById('filterTanggalMulai')?.addEventListener('change', muatRiwayatGabungan);
    document.getElementById('filterTanggalAkhir')?.addEventListener('change', muatRiwayatGabungan);
    document.getElementById('riwayatTypeChips')?.addEventListener('click', (e) => {
        const btn = e.target.closest('button[data-rw-type]');
        if (!btn) return;
        activeHistoryFilterType = btn.dataset.rwType;
        document.querySelectorAll('#riwayatTypeChips .pill-btn').forEach(b => b.classList.toggle('active', b === btn));
        renderFilteredHistory();
    });

    document.getElementById('listRiwayatContainer')?.addEventListener('click', async (e) => {
        const editBtn = e.target.closest('button[data-tx-edit]');
        const delBtn = e.target.closest('button[data-tx-del]');

        if (editBtn) {
            const txId = editBtn.dataset.txEdit;
            const found = cachedCombinedHistory.find(i => i.type === 'keluar' && String(i.id) === String(txId));
            if (!found) return;
            const t = found.raw;
            document.getElementById('editTxId').value = t.id;
            document.getElementById('editTxNominal').value = safeFloat(t.amount).toLocaleString('id-ID');
            document.getElementById('editTxDompet').value = t.asset_id || '';
            document.getElementById('editTxKategori').value = t.category_id || '';
            document.getElementById('editTxTanggal').value = String(t.transaction_date).substring(0, 10);
            document.getElementById('editTxCatatan').value = t.notes || '';
            document.getElementById('modalEditTransaksi').style.display = 'flex';
        } else if (delBtn) {
            const txId = delBtn.dataset.txDel;
            if (!await showConfirmDialog('Hapus transaksi ini dan kembalikan saldo dompet?', 'Hapus Transaksi', 'Hapus')) return;
            await runWithLock(`del-tx-${txId}`, delBtn, async () => {
                try {
                    const { error } = await supabaseClient.rpc('rpc_delete_expense', { p_tx_id: txId });
                    if (error) throw error;
                    showToast('Transaksi dihapus.', 'success');
                    await syncSemuaTampilan();
                } catch (err) {
                    showToast('Gagal menghapus: ' + err.message, 'error');
                }
            });
        }
    });

    const $inc = (n) => document.getElementById('editInc' + n);
    const tutupInc = () => { document.getElementById('modalEditPemasukan').style.display = 'none'; };
    document.getElementById('btnBatalEditInc').addEventListener('click', tutupInc);
    document.getElementById('listRiwayatContainer').addEventListener('click', (e) => {
        const btn = e.target.closest('[data-inc-edit]');
        const t = btn && cachedCombinedHistory.find(i => i.type === 'masuk' && String(i.id) === btn.dataset.incEdit)?.raw;
        if (!t) return;
        $inc('Dompet').innerHTML = document.getElementById('editTxDompet').innerHTML;
        $inc('Id').value = t.id;
        $inc('Nominal').value = safeFloat(t.amount).toLocaleString('id-ID');
        $inc('Sumber').value = t.pocket_name || '';
        $inc('Tanggal').value = String(t.income_date).slice(0, 10);
        $inc('Dompet').value = t.asset_id || '';
        $inc('Catatan').value = t.notes || '';
        document.getElementById('modalEditPemasukan').style.display = 'flex';
    });
    async function kirimInc(nama, isi, pesan) {
        await runWithLock('edit-inc', document.getElementById('btnSubmitEditInc'), async () => {
            const { error } = await supabaseClient.rpc(nama, isi);
            if (error) return showToast(error.message, 'error');
            tutupInc();
            showToast(pesan, 'success');
            await syncSemuaTampilan();
        });
    }
    document.getElementById('formEditPemasukan').addEventListener('submit', async (e) => {
        e.preventDefault();
        const amount = safeFloat($inc('Nominal').value);
        if (amount <= 0) return showToast('Nominal harus lebih dari 0.', 'warning');
        const lama = cachedCombinedHistory.find(i => i.type === 'masuk' && String(i.id) === $inc('Id').value)?.raw;
        if (!$inc('Dompet').value && lama?.asset_id) return showToast('Pilih dompet tujuan.', 'warning');
        await kirimInc('rpc_update_income', {
            p_income_id: $inc('Id').value, p_amount: amount, p_pocket_name: $inc('Sumber').value.trim() || 'Pemasukan',
            p_income_date: $inc('Tanggal').value, p_asset_id: $inc('Dompet').value || null, p_notes: $inc('Catatan').value.trim()
        }, 'Perubahan disimpan.');
    });
    document.getElementById('btnHapusInc').addEventListener('click', async () => {
        if (!await showConfirmDialog('Hapus pemasukan ini? Saldo dompet akan dikurangi.', 'Hapus Pemasukan', 'Hapus')) return;
        await kirimInc('rpc_delete_income', { p_income_id: $inc('Id').value }, 'Pemasukan dihapus.');
    });

    document.getElementById('btnHapusDariEdit')?.addEventListener('click', async (e) => {
        const txId = document.getElementById('editTxId').value;
        if (!await showConfirmDialog('Hapus transaksi ini dan kembalikan saldo dompet?', 'Hapus Transaksi', 'Hapus')) return;
        await runWithLock(`del-tx-${txId}`, e.currentTarget || null, async () => {
            const { error } = await supabaseClient.rpc('rpc_delete_expense', { p_tx_id: txId });
            if (error) return showToast('Gagal menghapus: ' + error.message, 'error');
            document.getElementById('modalEditTransaksi').style.display = 'none';
            showToast('Transaksi dihapus.', 'success');
            await syncSemuaTampilan();
        });
    });

    document.getElementById('btnBatalEditTx')?.addEventListener('click', () => {
        document.getElementById('modalEditTransaksi').style.display = 'none';
    });

    document.getElementById('formEditTransaksi')?.addEventListener('submit', async (e) => {
        e.preventDefault();
        const submitBtn = document.getElementById('btnSubmitEditTx');
        const txId = document.getElementById('editTxId').value;
        const amount = safeFloat(document.getElementById('editTxNominal').value);
        const assetId = document.getElementById('editTxDompet').value || null;
        const categoryId = document.getElementById('editTxKategori').value;
        const txDate = document.getElementById('editTxTanggal').value;
        const notes = document.getElementById('editTxCatatan').value.trim();

        if (!amount || amount <= 0) return showToast('Nominal tidak boleh nol.', 'warning');
        const asal = cachedCombinedHistory.find(i => i.type === 'keluar' && String(i.id) === txId)?.raw;
        // transaksi lama tanpa dompet boleh tetap tanpa dompet
        if (!assetId && asal?.asset_id) return showToast('Pilih dompet sumber pengeluaran.', 'warning');
        if (!categoryId) return showToast('Pilih kategori pengeluaran.', 'warning');

        await runWithLock('edit-tx', submitBtn, async () => {
            try {
                const { error } = await supabaseClient.rpc('rpc_update_expense', {
                    p_tx_id: txId,
                    p_amount: amount,
                    p_category_id: categoryId,
                    p_transaction_date: txDate,
                    p_asset_id: assetId,
                    p_notes: notes
                });
                if (error) throw error;
                document.getElementById('modalEditTransaksi').style.display = 'none';
                showToast('Perubahan disimpan.', 'success');
                await syncSemuaTampilan();
            } catch (err) {
                showToast('Gagal menyimpan perubahan: ' + err.message, 'error');
            }
        });
    });

    document.getElementById('formTambahKategori')?.addEventListener('submit', async (e) => {
        e.preventDefault();
        const nama = document.getElementById('namaKategoriBaru')?.value.trim();
        if (!nama) return;
        const userId = await getCurrentUserId();
        const { error } = await supabaseClient.from('categories').insert([{ user_id: userId, name: nama }]);
        if (error) return showToast(error.message, 'error');
        document.getElementById('namaKategoriBaru').value = '';
        showToast('Kategori ditambahkan.', 'success');
        await muatKategori();
    });

    document.getElementById('btnHapusKategori')?.addEventListener('click', async () => {
        const catId = document.getElementById('hapusKategoriPilihan')?.value;
        if (!catId) return;
        if (!await showConfirmDialog('Hapus kategori terpilih?', 'Hapus Kategori', 'Hapus')) return;
        const userId = await getCurrentUserId();
        const { error } = await supabaseClient.from('categories').delete().eq('id', catId).eq('user_id', userId);
        if (error) return showToast(error.message, 'error');
        showToast('Kategori dihapus.', 'success');
        await muatKategori();
    });

    document.getElementById('btnDownloadPDF')?.addEventListener('click', () => eksporLaporan('pdf'));
    document.getElementById('btnDownloadExcel')?.addEventListener('click', () => eksporLaporan('excel'));

    if (typeof window.initAssetEvents === 'function') window.initAssetEvents();
    if (typeof window.initDebtEvents === 'function') window.initDebtEvents();
}

document.addEventListener('DOMContentLoaded', async () => {
    if (localStorage.getItem('domptTheme') === 'dark') {
        document.body.classList.add('dark-mode');
        const icon = document.getElementById('themeIcon');
        if (icon) icon.className = 'fa-solid fa-sun';
    }

    initCalcKeypad();
    initAuthEvents();
    bindEvents();

    let loadedUserId = null;
    const applySessionUi = async (session) => {
        const userId = session?.user?.id || null;
        if (userId && userId === loadedUserId) return;
        loadedUserId = userId;
        const loginSec = document.getElementById('section-login');
        const appWrap = document.getElementById('main-app-wrapper');
        const nav = document.getElementById('bottom-nav');

        if (session && session.user) {
            if (loginSec) loginSec.classList.remove('active');
            if (appWrap) appWrap.style.display = 'block';
            if (nav) nav.style.display = 'grid';

            const email = session.user.email || 'Pengguna';
            const shortName = email.split('@')[0];
            const initials = shortName.slice(0, 2).toUpperCase();

            document.getElementById('user-display').textContent = shortName;
            document.getElementById('user-avatar-initials').textContent = initials;
            document.getElementById('profile-avatar-lg').textContent = initials;
            document.getElementById('profile-name-display').textContent = shortName;
            document.getElementById('profile-email-display').textContent = email;

            await syncSemuaTampilan();
        } else {
            if (loginSec) loginSec.classList.add('active');
            if (appWrap) appWrap.style.display = 'none';
            if (nav) nav.style.display = 'none';
        }
    };

    supabaseClient.auth.onAuthStateChange((event, newSession) => {
        if (event === 'PASSWORD_RECOVERY') {
            document.getElementById('modalPasswordBaru').style.display = 'flex';
        }
        setTimeout(() => applySessionUi(newSession), 0);
    });
});
