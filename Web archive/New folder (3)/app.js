// ============================================================================
// DOMPT - APP.JS (CORE CONTROLLER, AUTH, TRANSAKSI, BUDGET & LAPORAN)
// ============================================================================

const supabaseUrl = 'https://vegzeednaelfozoawsmu.supabase.co';
const supabaseKey = 'sb_publishable_g8_gHP4xhxALN9yKUosYwQ_jYbis5S7';
const supabaseClient = (window.supabase && typeof window.supabase.createClient === 'function')
    ? window.supabase.createClient(supabaseUrl, supabaseKey)
    : null;

const ALL_BUDGET_VALUE = '__ALL__';
const DEFAULT_CATEGORIES = [
    'Makan & Minum',
    'Transportasi',
    'Belanja Harian',
    'Tagihan & Utilitas',
    'Hiburan',
    'Lainnya'
];

let mapKategori = {};
let mapDompet = {};
let cachedTransactionsMap = {};
let kategoriChartInstance = null;
let kpiBarChartInstance = null;
let isBalanceHidden = true;
let authMode = 'login';
let isAuthBusy = false;
let isAppInitialized = false;
let isEventsBound = false;
const activeLocks = new Set();
const formRequestKeys = new Map();

// ================= UTILITAS KEAMANAN, LOCK, PAGINASI & FORMAT =================
function escapeHtml(str) {
    return String(str ?? '')
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#39;');
}
window.escapeHtml = escapeHtml;

function generateRequestKey(prefix = 'req') {
    const rand = (window.crypto && typeof window.crypto.randomUUID === 'function')
        ? window.crypto.randomUUID()
        : `${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
    return `${prefix}_${rand}`;
}
window.generateRequestKey = generateRequestKey;

function getStickyRequestKey(formKey, signature) {
    const existing = formRequestKeys.get(formKey);
    if (existing && existing.signature === signature) {
        return existing.key;
    }
    const newKey = generateRequestKey(formKey);
    formRequestKeys.set(formKey, { signature, key: newKey });
    return newKey;
}
window.getStickyRequestKey = getStickyRequestKey;

function clearStickyRequestKey(formKey) {
    formRequestKeys.delete(formKey);
}
window.clearStickyRequestKey = clearStickyRequestKey;

/**
 * Mengambil seluruh baris tabel tanpa terpotong batas default 1.000 baris Supabase.
 * Menggunakan .range() bertahap dengan pengurutan stabil (ditambah order id).
 */
async function fetchAllRows(buildQueryFn, pageSize = 1000) {
    const allRows = [];
    let from = 0;

    while (true) {
        const to = from + pageSize - 1;
        const { data, error } = await buildQueryFn().range(from, to);
        if (error) throw error;
        if (!data || data.length === 0) break;

        allRows.push(...data);
        if (data.length < pageSize) break;
        from += pageSize;
    }

    return allRows;
}
window.fetchAllRows = fetchAllRows;

async function runWithLock(lockKey, buttonEl, asyncTask) {
    if (activeLocks.has(lockKey)) return null;
    activeLocks.add(lockKey);

    let prevHtml = '';
    if (buttonEl) {
        prevHtml = buttonEl.innerHTML;
        buttonEl.disabled = true;
        buttonEl.innerHTML = `<i class="fa-solid fa-spinner fa-spin"></i> Memproses...`;
    }

    try {
        return await asyncTask();
    } finally {
        activeLocks.delete(lockKey);
        if (buttonEl) {
            buttonEl.disabled = false;
            buttonEl.innerHTML = prevHtml;
        }
    }
}
window.runWithLock = runWithLock;

function showToast(message, type = 'info', duration = 3200) {
    const container = document.getElementById('toast-container');
    if (!container) return;
    const iconMap = {
        success: 'fa-circle-check',
        error: 'fa-circle-exclamation',
        warning: 'fa-triangle-exclamation',
        info: 'fa-circle-info'
    };
    const toast = document.createElement('div');
    toast.className = `toast-item toast-${type}`;
    toast.innerHTML = `<div class="toast-badge"><i class="fa-solid ${iconMap[type] || iconMap.info}"></i></div><div style="flex:1;">${escapeHtml(message).replace(/\n/g, '<br>')}</div>`;
    container.appendChild(toast);
    setTimeout(() => {
        toast.classList.add('toast-exit');
        setTimeout(() => toast.remove(), 200);
    }, duration);
}
window.showToast = showToast;

function showConfirmDialog(message, title = 'Konfirmasi', okLabel = 'Ya, Lanjutkan') {
    return new Promise((resolve) => {
        const backdrop = document.getElementById('customDialogBackdrop');
        const titleEl = document.getElementById('customDialogTitle');
        const msgEl = document.getElementById('customDialogMessage');
        const inputWrap = document.getElementById('customDialogInputWrap');
        const btnOk = document.getElementById('customDialogOk');
        const btnCancel = document.getElementById('customDialogCancel');
        if (!backdrop || !btnOk || !btnCancel) return resolve(window.confirm(message));

        titleEl.textContent = title;
        msgEl.textContent = message;
        inputWrap.style.display = 'none';
        btnOk.textContent = okLabel;
        backdrop.style.display = 'flex';

        const cleanup = (result) => {
            backdrop.style.display = 'none';
            btnOk.onclick = null;
            btnCancel.onclick = null;
            backdrop.onclick = null;
            resolve(result);
        };
        btnOk.onclick = () => cleanup(true);
        btnCancel.onclick = () => cleanup(false);
        backdrop.onclick = (e) => { if (e.target === backdrop) cleanup(false); };
    });
}
window.showConfirmDialog = showConfirmDialog;

function showPromptDialog(message, placeholder = '', title = 'Masukkan Data', inputType = 'text') {
    return new Promise((resolve) => {
        const backdrop = document.getElementById('customDialogBackdrop');
        const titleEl = document.getElementById('customDialogTitle');
        const msgEl = document.getElementById('customDialogMessage');
        const inputWrap = document.getElementById('customDialogInputWrap');
        const inputEl = document.getElementById('customDialogInput');
        const btnOk = document.getElementById('customDialogOk');
        const btnCancel = document.getElementById('customDialogCancel');
        if (!backdrop || !inputEl || !btnOk || !btnCancel) return resolve(window.prompt(message));

        titleEl.textContent = title;
        msgEl.textContent = message;
        inputWrap.style.display = 'block';
        inputEl.type = inputType;
        inputEl.value = '';
        inputEl.placeholder = placeholder;
        btnOk.textContent = 'Simpan';
        backdrop.style.display = 'flex';
        setTimeout(() => inputEl.focus(), 80);

        const cleanup = (val) => {
            backdrop.style.display = 'none';
            inputWrap.style.display = 'none';
            inputEl.type = 'text';
            btnOk.onclick = null;
            btnCancel.onclick = null;
            inputEl.onkeydown = null;
            backdrop.onclick = null;
            resolve(val);
        };
        btnOk.onclick = () => cleanup(inputEl.value);
        btnCancel.onclick = () => cleanup(null);
        inputEl.onkeydown = (e) => {
            if (e.key === 'Enter') { e.preventDefault(); cleanup(inputEl.value); }
            else if (e.key === 'Escape') cleanup(null);
        };
        backdrop.onclick = (e) => { if (e.target === backdrop) cleanup(null); };
    });
}
window.showPromptDialog = showPromptDialog;

// ================= TEMA TERANG / GELAP =================
function applyTheme(theme) {
    const isDark = theme === 'dark';
    document.documentElement.setAttribute('data-theme', isDark ? 'dark' : 'light');
    const icon = document.getElementById('themeIcon');
    if (icon) {
        icon.className = isDark ? 'fa-solid fa-sun' : 'fa-solid fa-moon';
    }
    try {
        localStorage.setItem('domptTheme', isDark ? 'dark' : 'light');
    } catch (_) {}
}

function initTheme() {
    let saved = 'light';
    try {
        saved = localStorage.getItem('domptTheme')
            || (window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light');
    } catch (_) {}
    applyTheme(saved);
}

// ================= DROPDOWN CUSTOM SOLID =================
function syncGlassSelect(selectEl) {
    if (!selectEl || selectEl.dataset.noGlass === '1') return;
    let wrapper = selectEl.parentElement;
    if (!wrapper || !wrapper.classList.contains('glass-select-wrapper')) {
        wrapper = document.createElement('div');
        wrapper.className = 'glass-select-wrapper';
        if (selectEl.dataset.compact === 'true') wrapper.classList.add('compact');
        if (selectEl.dataset.align === 'right') wrapper.classList.add('align-right');

        selectEl.parentNode.insertBefore(wrapper, selectEl);
        wrapper.appendChild(selectEl);
        selectEl.classList.add('glass-native-hidden');

        const trigger = document.createElement('button');
        trigger.type = 'button';
        trigger.className = 'glass-select-trigger';
        trigger.innerHTML = `<span class="glass-select-trigger-text"></span><i class="fa-solid fa-chevron-down glass-select-arrow"></i>`;

        const menu = document.createElement('div');
        menu.className = 'glass-select-menu';
        wrapper.appendChild(trigger);
        wrapper.appendChild(menu);

        trigger.addEventListener('click', (e) => {
            e.stopPropagation();
            const isOpen = wrapper.classList.contains('open');
            document.querySelectorAll('.glass-select-wrapper.open').forEach(w => w.classList.remove('open'));
            if (!isOpen) wrapper.classList.add('open');
        });
    }

    const triggerText = wrapper.querySelector('.glass-select-trigger-text');
    const menu = wrapper.querySelector('.glass-select-menu');
    if (!triggerText || !menu) return;

    const options = Array.from(selectEl.options);
    const selectedOpt = options[selectEl.selectedIndex] || options[0];
    triggerText.textContent = selectedOpt ? selectedOpt.text : '-- Pilih --';

    menu.innerHTML = '';
    options.forEach((opt) => {
        const item = document.createElement('div');
        const isDisabled = opt.disabled;
        item.className = 'glass-select-option'
            + (opt.value === selectEl.value ? ' selected' : '')
            + (isDisabled ? ' disabled' : '');
        item.innerHTML = `<span>${escapeHtml(opt.text)}</span>${opt.value === selectEl.value ? '<i class="fa-solid fa-check" style="font-size:0.75rem;"></i>' : ''}`;
        item.addEventListener('click', (e) => {
            e.stopPropagation();
            if (isDisabled) return;
            selectEl.value = opt.value;
            selectEl.dispatchEvent(new Event('change', { bubbles: true }));
            wrapper.classList.remove('open');
            syncGlassSelect(selectEl);
        });
        menu.appendChild(item);
    });
}
window.syncGlassSelect = syncGlassSelect;

function initGlassDropdowns() {
    document.querySelectorAll('select').forEach(syncGlassSelect);
    document.addEventListener('click', () => {
        document.querySelectorAll('.glass-select-wrapper.open').forEach(w => w.classList.remove('open'));
    });
    document.addEventListener('change', (e) => {
        if (e.target && e.target.tagName === 'SELECT') syncGlassSelect(e.target);
    });
    const observer = new MutationObserver((mutations) => {
        for (const m of mutations) {
            if (m.target && m.target.tagName === 'SELECT') syncGlassSelect(m.target);
            m.addedNodes.forEach((node) => {
                if (node.nodeType !== 1) return;
                if (node.tagName === 'SELECT') syncGlassSelect(node);
                else node.querySelectorAll?.('select').forEach(syncGlassSelect);
            });
        }
    });
    observer.observe(document.body, { childList: true, subtree: true });
}

// ================= AUTENTIKASI & SESI SUPABASE =================
async function getCurrentUserId() {
    if (!supabaseClient) throw new Error('Koneksi Supabase gagal dimuat. Periksa koneksi internet.');
    const { data, error } = await supabaseClient.auth.getSession();
    if (error) throw error;
    const uid = data?.session?.user?.id;
    if (!uid) {
        tutupBrankasApp();
        throw new Error('Sesi pengguna berakhir. Silakan masuk kembali.');
    }
    return uid;
}
window.getCurrentUserId = getCurrentUserId;

function getTanggalHariIni() {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}
window.getTanggalHariIni = getTanggalHariIni;

function getRentangBulan(offsetBulan = 0) {
    const now = new Date();
    const awal = new Date(now.getFullYear(), now.getMonth() + offsetBulan, 1);
    const akhir = new Date(now.getFullYear(), now.getMonth() + offsetBulan + 1, 0);
    const fmt = (dt) => `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}-${String(dt.getDate()).padStart(2, '0')}`;
    return { start: fmt(awal), end: fmt(akhir) };
}
window.getRentangBulan = getRentangBulan;

function setPresetBudgetBulanIni() {
    const { start, end } = getRentangBulan(0);
    const sEl = document.getElementById('startDate');
    const eEl = document.getElementById('endDate');
    if (sEl) sEl.value = start;
    if (eEl) eEl.value = end;
}
window.setPresetBudgetBulanIni = setPresetBudgetBulanIni;

function parseLocalDate(dateStr) {
    if (!dateStr) return null;
    const parts = String(dateStr).substring(0, 10).split('-');
    if (parts.length !== 3) return null;
    const dt = new Date(parseInt(parts[0], 10), parseInt(parts[1], 10) - 1, parseInt(parts[2], 10));
    return isNaN(dt.getTime()) ? null : dt;
}

/**
 * Budget aktif hanya jika start_date <= hariIniStr <= end_date
 */
function getBudgetPhase(budgetItem, hariIniStr) {
    const startStr = budgetItem?.start_date ? String(budgetItem.start_date).substring(0, 10) : '';
    const endStr = budgetItem?.end_date ? String(budgetItem.end_date).substring(0, 10) : '';
    if (startStr && hariIniStr < startStr) return 'upcoming';
    if (endStr && hariIniStr > endStr) return 'expired';
    return 'active';
}

function isBudgetStillActive(budgetItem, hariIniStr) {
    return getBudgetPhase(budgetItem, hariIniStr) === 'active';
}

function getStatusWarna(persenTerpakai, sisaNilai, phase = 'active') {
    if (phase === 'upcoming') {
        return { label: 'Belum Mulai', color: 'var(--accent-indigo)', bg: 'var(--accent-indigo-soft)', bar: 'var(--accent-indigo)' };
    }
    if (phase === 'expired' || phase === true) {
        return { label: 'Selesai', color: 'var(--text-secondary)', bg: 'var(--surface-muted)', bar: 'var(--text-secondary)' };
    }
    if (sisaNilai < 0 || persenTerpakai >= 100) {
        return { label: 'Melebihi', color: 'var(--semantic-red)', bg: 'var(--semantic-red-soft)', bar: 'var(--semantic-red)' };
    }
    if (persenTerpakai >= 80) {
        return { label: 'Hampir Habis', color: 'var(--semantic-amber)', bg: 'var(--semantic-amber-soft)', bar: 'var(--semantic-amber)' };
    }
    return { label: 'Aman', color: 'var(--semantic-green)', bg: 'var(--semantic-green-soft)', bar: 'var(--semantic-green)' };
}

// ================= KALKULATOR INPUT UNIVERSAL & TOOLBAR MOBILE =================
function parseNomorIndonesia(numStr) {
    if (!numStr) return 0;
    const clean = String(numStr).trim();
    if (!clean) return 0;
    if (clean.includes(',')) {
        return parseFloat(clean.replace(/\./g, '').replace(',', '.')) || 0;
    }
    if (/^\d{1,3}(?:\.\d{3})+$/.test(clean)) {
        return parseFloat(clean.replace(/\./g, '')) || 0;
    }
    const dotCount = (clean.match(/\./g) || []).length;
    if (dotCount === 1) {
        return parseFloat(clean) || 0;
    }
    return parseFloat(clean.replace(/\./g, '')) || 0;
}

function expandSingkatanK(str) {
    return String(str).replace(/(\d+(?:[.,]\d+)*)\s*[kK]/g, (_, numPart) => {
        const base = parseNomorIndonesia(numPart);
        const val = base * 1000;
        return Number.isInteger(val) ? String(val) : String(parseFloat(val.toFixed(4)));
    });
}

function evaluasiEkspresiAngka(expr) {
    if (!expr) return 0;
    const expanded = expandSingkatanK(expr);
    const normalized = expanded
        .replace(/\./g, '')
        .replace(/,/g, '.')
        .replace(/×/g, '*')
        .replace(/÷/g, '/')
        .replace(/[^0-9+\-*/.]/g, '')
        .replace(/[+\-*/.]+$/, '');
    if (!normalized) return 0;

    try {
        const tokens = normalized.match(/(\d+(?:\.\d+)?|[+\-*/])/g);
        if (!tokens || tokens.length === 0) return 0;

        const normalizedTokens = [];
        for (let i = 0; i < tokens.length; i++) {
            const tok = tokens[i];
            if (tok === '-' && (i === 0 || ['+', '-', '*', '/'].includes(tokens[i - 1]))) {
                const nextNum = parseFloat(tokens[i + 1]);
                if (!isNaN(nextNum)) {
                    normalizedTokens.push(-nextNum);
                    i++;
                }
            } else if (['+', '-', '*', '/'].includes(tok)) {
                normalizedTokens.push(tok);
            } else {
                const num = parseFloat(tok);
                if (!isNaN(num)) normalizedTokens.push(num);
            }
        }

        if (normalizedTokens.length === 0) return 0;

        const pass1 = [normalizedTokens[0]];
        for (let i = 1; i < normalizedTokens.length; i += 2) {
            const op = normalizedTokens[i];
            const rhs = Number(normalizedTokens[i + 1]);
            if (isNaN(rhs)) break;

            if (op === '*') {
                pass1[pass1.length - 1] = Number(pass1[pass1.length - 1]) * rhs;
            } else if (op === '/') {
                if (rhs === 0) return 0;
                pass1[pass1.length - 1] = Number(pass1[pass1.length - 1]) / rhs;
            } else {
                pass1.push(op, rhs);
            }
        }

        let result = Number(pass1[0]) || 0;
        for (let i = 1; i < pass1.length; i += 2) {
            const op = pass1[i];
            const rhs = Number(pass1[i + 1]) || 0;
            if (op === '+') result += rhs;
            else if (op === '-') result -= rhs;
        }

        if (!isFinite(result)) return 0;
        return result % 1 !== 0 ? parseFloat(result.toFixed(2)) : result;
    } catch (e) {
        return 0;
    }
}

function safeFloat(val) {
    if (val === null || val === undefined || val === '') return 0;
    if (typeof val === 'number') return isNaN(val) ? 0 : val;
    const str = String(val).trim();
    if (!str) return 0;
    if (/[+\-×÷*/kK]/.test(str)) {
        const evaluated = evaluasiEkspresiAngka(str);
        return isNaN(evaluated) ? 0 : evaluated;
    }
    return parseNomorIndonesia(str);
}
window.safeFloat = safeFloat;

function formatRupiahRealtime(input, sedangHapus = false) {
    if (!input) return;
    const raw = input.value.replace(/[^0-9+\-*/.,×÷kK]/g, '');
    const bagian = raw.split(/([+\-×÷*/])/);

    for (let i = 0; i < bagian.length; i++) {
        let seg = bagian[i];
        if (!seg) continue;

        if (/^[+\-×÷*/]$/.test(seg)) {
            if (seg === '*') bagian[i] = '×';
            else if (seg === '/') bagian[i] = '÷';
            continue;
        }

        const kMatch = seg.match(/^([0-9.,]+)[kK](.*)$/);
        if (kMatch) {
            const val = parseNomorIndonesia(kMatch[1]) * 1000;
            const formattedVal = Number.isInteger(val)
                ? val.toLocaleString('id-ID')
                : String(parseFloat(val.toFixed(2))).replace('.', ',');
            bagian[i] = formattedVal + (kMatch[2] || '');
            continue;
        }

        if (seg.includes(',')) {
            const [intPart, decPart] = seg.split(',');
            const digitsOnly = intPart.replace(/\./g, '').replace(/^0+(?=\d)/, '');
            const formattedInt = digitsOnly ? digitsOnly.replace(/\B(?=(\d{3})+(?!\d))/g, '.') : (intPart.includes('0') ? '0' : '');
            bagian[i] = `${formattedInt},${decPart.slice(0, 4)}`;
        } else {
            if (/^\d{1,3}\.\d{0,2}$/.test(seg) && !(sedangHapus && /\.\d{2}$/.test(seg))) {
                bagian[i] = seg;
            } else {
                const digitsOnly = seg.replace(/\./g, '').replace(/^0+(?=\d)/, '');
                bagian[i] = digitsOnly ? digitsOnly.replace(/\B(?=(\d{3})+(?!\d))/g, '.') : (seg.includes('0') ? '0' : '');
            }
        }
    }

    input.value = bagian.join('');
}
window.formatRupiahRealtime = formatRupiahRealtime;

function hitungOtomatis(input) {
    if (!input || !input.value) return false;
    if (/[+\-×÷*/kK]/.test(input.value)) {
        const hasil = evaluasiEkspresiAngka(input.value);
        input.value = hasil > 0 ? String(hasil).replace('.', ',') : '';
        formatRupiahRealtime(input);
        return true;
    }
    return false;
}

function initCalcMobileToolbar() {
    if (document.getElementById('calcMobileToolbar')) return;

    const bar = document.createElement('div');
    bar.id = 'calcMobileToolbar';
    bar.className = 'calc-mobile-toolbar';
    const keys = [
        { label: '+', val: '+' },
        { label: '−', val: '-' },
        { label: '×', val: '×' },
        { label: '÷', val: '÷' },
        { label: 'k', val: 'k', accent: true }
    ];

    bar.innerHTML = keys.map(k =>
        `<button type="button" class="calc-key-btn ${k.accent ? 'calc-key-accent' : ''}" data-calc-char="${k.val}">${k.label}</button>`
    ).join('');
    document.body.appendChild(bar);

    let activeCalcInput = null;
    let suppressAutoCalc = false;

    const showBarFor = (el) => {
        activeCalcInput = el;
        bar.classList.add('active');
    };

    const hideBar = () => {
        activeCalcInput = null;
        bar.classList.remove('active');
    };

    document.addEventListener('focusin', (e) => {
        if (e.target && e.target.classList?.contains('calc-input')) {
            showBarFor(e.target);
        }
    });

    document.addEventListener('focusout', (e) => {
        if (e.target && e.target.classList?.contains('calc-input')) {
            setTimeout(() => {
                if (suppressAutoCalc) return;
                const focused = document.activeElement;
                if (!focused || !focused.classList?.contains('calc-input')) {
                    hideBar();
                }
            }, 60);
        }
    });

    const handleToolbarPress = (e) => {
        const btn = e.target.closest('button[data-calc-char]');
        if (!btn) return;
        e.preventDefault();
        e.stopPropagation();

        if (!activeCalcInput) return;
        suppressAutoCalc = true;

        const ch = btn.dataset.calcChar;
        const inp = activeCalcInput;
        const start = inp.selectionStart ?? inp.value.length;
        const end = inp.selectionEnd ?? inp.value.length;
        const nextVal = inp.value.slice(0, start) + ch + inp.value.slice(end);
        inp.value = nextVal;
        formatRupiahRealtime(inp);

        const newPos = inp.value.length;
        inp.focus();
        try { inp.setSelectionRange(newPos, newPos); } catch (_) {}

        setTimeout(() => { suppressAutoCalc = false; }, 80);
    };

    bar.addEventListener('pointerdown', handleToolbarPress);
    bar.addEventListener('mousedown', (e) => {
        if (e.target.closest('button[data-calc-char]')) e.preventDefault();
    });

    window.shouldSuppressAutoCalc = () => suppressAutoCalc;
}

function initUniversalNumericInputs() {
    initCalcMobileToolbar();

    document.addEventListener('input', (e) => {
        if (e.target?.classList.contains('calc-input')) formatRupiahRealtime(e.target, e.inputType?.startsWith('delete'));
    });
    document.addEventListener('blur', (e) => {
        if (e.target?.classList.contains('calc-input')) {
            if (typeof window.shouldSuppressAutoCalc === 'function' && window.shouldSuppressAutoCalc()) return;
            hitungOtomatis(e.target);
        }
    }, true);
    document.addEventListener('keydown', (e) => {
        if (!e.target?.classList.contains('calc-input')) return;
        if (e.key === 'Enter') {
            if (hitungOtomatis(e.target)) {
                e.preventDefault();
                return;
            }
            if (e.target.id === 'nominal') {
                e.preventDefault();
                document.getElementById('catatan')?.focus();
            }
        }
    });
}

function isTxWithinBudget(tx, budgetItem) {
    if (String(tx.category_id) !== String(budgetItem.category_id)) return false;
    const startClean = budgetItem.start_date ? String(budgetItem.start_date).substring(0, 10) : '';
    const endClean = budgetItem.end_date ? String(budgetItem.end_date).substring(0, 10) : '';
    const tDate = String(tx.transaction_date || '').substring(0, 10);
    if (startClean && tDate < startClean) return false;
    if (endClean && tDate > endClean) return false;
    return true;
}

function hitungTerpakaiUntukBudget(budgetItem, allTxs) {
    return allTxs
        .filter(t => isTxWithinBudget(t, budgetItem))
        .reduce((sum, t) => sum + safeFloat(t.amount), 0);
}

/**
 * Menghitung total pengeluaran unik yang tercakup dalam sekumpulan budget
 * sehingga transaksi tidak pernah terhitung dua kali jika ada data lama bertumpuk.
 */
function hitungTotalTerpakaiUnik(budgetList, allTxs) {
    if (!budgetList || budgetList.length === 0) return 0;
    const countedTxIds = new Set();
    let total = 0;

    allTxs.forEach(tx => {
        const txKey = tx.id ? String(tx.id) : `${tx.category_id}_${tx.transaction_date}_${tx.amount}_${tx.created_at || ''}`;
        if (countedTxIds.has(txKey)) return;

        const matched = budgetList.some(b => isTxWithinBudget(tx, b));
        if (matched) {
            countedTxIds.add(txKey);
            total += safeFloat(tx.amount);
        }
    });

    return total;
}

// ================= SINKRONISASI GLOBAL & DOMPET =================
async function syncSemuaTampilan() {
    await muatDropdownDompet();
    await updateDashboardBalance();
    await hitungSisaBudget();
    await muatBudgetAktif();
    if (typeof window.muatDaftarAset === 'function') await window.muatDaftarAset();
}
window.syncSemuaTampilan = syncSemuaTampilan;

async function muatDropdownDompet() {
    try {
        const userId = await getCurrentUserId();
        const { data, error } = await supabaseClient
            .from('assets')
            .select('id, name, balance, gold_grams, gold_price_per_gram')
            .eq('user_id', userId)
            .order('created_at', { ascending: true })
            .order('id', { ascending: true });
        if (error) throw error;

        const safeAssets = data || [];
        mapDompet = {};
        safeAssets.forEach(a => {
            const effBal = typeof window.getEffectiveAssetBalance === 'function'
                ? window.getEffectiveAssetBalance(a)
                : safeFloat(a.balance);
            mapDompet[a.id] = { name: a.name, balance: effBal };
        });

        const savedWallet = localStorage.getItem('domptLastWallet') || '';
        const walletDropdownConfigs = [
            { id: 'dompetTransaksi', placeholder: '-- Tidak memotong dompet --', preferred: savedWallet },
            { id: 'editTxDompet', placeholder: '-- Tidak memotong dompet --', preferred: null },
            { id: 'incomeDompetSelect', placeholder: '-- Tidak menambah dompet --', preferred: null },
            { id: 'editIncomeDompet', placeholder: '-- Tidak menambah dompet --', preferred: null }
        ];

        walletDropdownConfigs.forEach(cfg => {
            const el = document.getElementById(cfg.id);
            if (!el) return;
            const prevVal = el.value;
            let html = `<option value="">${cfg.placeholder}</option>`;
            safeAssets.forEach(a => {
                const effBal = mapDompet[a.id]?.balance || 0;
                html += `<option value="${escapeHtml(a.id)}">${escapeHtml(a.name)} (Rp ${effBal.toLocaleString('id-ID')})</option>`;
            });
            el.innerHTML = html;
            if (prevVal && mapDompet[prevVal]) el.value = prevVal;
            else if (cfg.preferred && mapDompet[cfg.preferred]) el.value = cfg.preferred;
            syncGlassSelect(el);
        });
    } catch (err) {
        console.error('Gagal memuat dropdown dompet:', err);
    }
}
window.muatDropdownDompet = muatDropdownDompet;

// ================= MODAL CATAT (UANG KELUAR / UANG MASUK) =================
function bukaModalCatat(mode = 'keluar') {
    const modal = document.getElementById('modalCatatTransaksi');
    if (!modal) return;
    setHariIni();
    const incTgl = document.getElementById('incomeTanggal');
    if (incTgl) incTgl.value = getTanggalHariIni();
    muatDropdownDompet();
    if (typeof window.renderDropdownSumberPocketBudget === 'function') window.renderDropdownSumberPocketBudget();

    const isKeluar = mode === 'keluar';
    document.getElementById('tabCatatKeluar')?.classList.toggle('active', isKeluar);
    document.getElementById('tabCatatMasuk')?.classList.toggle('active', !isKeluar);

    const formKeluar = document.getElementById('formTransaksi');
    const formMasuk = document.getElementById('formPemasukan');
    if (formKeluar) formKeluar.style.display = isKeluar ? 'block' : 'none';
    if (formMasuk) formMasuk.style.display = !isKeluar ? 'block' : 'none';

    modal.style.display = 'flex';
    setTimeout(() => {
        document.getElementById(isKeluar ? 'nominal' : 'incomeNominal')?.focus();
    }, 80);
}
window.bukaModalCatat = bukaModalCatat;

// ================= NAVIGASI 4 TAB & SUB-SWITCH BUDGET/DOMPET =================
function setHariIni() {
    const tglEl = document.getElementById('tanggal');
    if (tglEl) tglEl.value = getTanggalHariIni();
}
window.setHariIni = setHariIni;

function switchTab(tabId, el) {
    document.querySelectorAll('#main-app-wrapper .app-section').forEach(s => s.classList.remove('active'));
    document.querySelectorAll('.nav-item').forEach(n => n.classList.remove('active'));
    document.getElementById('section-' + tabId)?.classList.add('active');
    if (el) el.classList.add('active');

    const homeHeroEl = document.getElementById('home-hero-card');
    if (homeHeroEl) homeHeroEl.style.display = (tabId === 'input') ? 'block' : 'none';

    if (tabId === 'input') {
        setHariIni();
        muatDropdownDompet();
    } else if (tabId === 'budget') {
        if (typeof window.muatDataPemasukan === 'function') window.muatDataPemasukan();
        if (typeof window.muatDaftarAset === 'function') window.muatDaftarAset();
    } else if (tabId === 'riwayat') {
        if (typeof window.muatDataPemasukan === 'function') window.muatDataPemasukan();
    } else if (tabId === 'profil') {
        hitungSisaBudget();
    }
}
window.switchTab = switchTab;

function switchSubKantong(subName) {
    const isBudget = subName === 'budget';
    document.getElementById('subBtnBudget')?.classList.toggle('active', isBudget);
    document.getElementById('subBtnAset')?.classList.toggle('active', !isBudget);
    const panelBudget = document.getElementById('subpanel-budget');
    const panelAset = document.getElementById('subpanel-aset');
    if (panelBudget) panelBudget.style.display = isBudget ? 'flex' : 'none';
    if (panelAset) panelAset.style.display = !isBudget ? 'flex' : 'none';
}
window.switchSubKantong = switchSubKantong;

function bukaTabKantongAset(subName) {
    switchTab('budget', document.querySelector('.nav-item[data-tab="budget"]'));
    switchSubKantong(subName);
}
window.bukaTabKantongAset = bukaTabKantongAset;

function toggleBalance() {
    isBalanceHidden = !isBalanceHidden;
    const balanceEl = document.getElementById('total-balance');
    const heroAssetEl = document.getElementById('hero-total-asset');
    const eyeIcon = document.getElementById('eye-icon');
    if (!balanceEl || !eyeIcon) return;

    balanceEl.classList.toggle('hidden-amount', isBalanceHidden);
    if (heroAssetEl) heroAssetEl.classList.toggle('hidden-amount', isBalanceHidden);
    eyeIcon.className = isBalanceHidden ? 'fa-solid fa-eye-slash' : 'fa-solid fa-eye';
}
window.toggleBalance = toggleBalance;

// ================= DASHBOARD KPI, BAR CHART & DONUT CHART =================
function formatSumbuYCompact(val) {
    const num = Number(val) || 0;
    if (num === 0) return '0';
    if (num >= 1000000) {
        const jt = num / 1000000;
        const formatted = Number.isInteger(jt)
            ? String(jt)
            : String(parseFloat(jt.toFixed(2))).replace('.', ',');
        return `${formatted}jt`;
    }
    if (num >= 1000) {
        const rb = num / 1000;
        const formatted = Number.isInteger(rb)
            ? String(rb)
            : String(parseFloat(rb.toFixed(1))).replace('.', ',');
        return `${formatted}rb`;
    }
    return String(num);
}

function renderGrafikKpiBar(safeTxs, referenceDate = new Date()) {
    const canvas = document.getElementById('chartKpiBarCanvas');
    const total7El = document.getElementById('kpi7DaysTotal');
    const summaryEl = document.getElementById('kpi7DaysSummary');
    if (!canvas || !window.Chart) return;

    const hariSingkat = ['Min', 'Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab'];
    const hariLengkap = ['Minggu', 'Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu'];
    const bulanSingkat = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];

    const toLocalYMD = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

    const baseDate = new Date(
        referenceDate.getFullYear(),
        referenceDate.getMonth(),
        referenceDate.getDate()
    );

    const dailyTotalsMap = {};
    (safeTxs || []).forEach(t => {
        const key = String(t.transaction_date || '').substring(0, 10);
        if (key) {
            dailyTotalsMap[key] = (dailyTotalsMap[key] || 0) + safeFloat(t.amount);
        }
    });

    const labels = [];
    const values = [];
    const tooltipTitles = [];

    for (let offset = 6; offset >= 0; offset--) {
        const d = new Date(baseDate.getFullYear(), baseDate.getMonth(), baseDate.getDate() - offset);
        const ymd = toLocalYMD(d);
        const dayIdx = d.getDay();
        const tglSingkat = `${d.getDate()}/${d.getMonth() + 1}`;

        let barisPertama = hariSingkat[dayIdx];
        if (offset === 1) barisPertama = 'Kemarin';
        else if (offset === 0) barisPertama = 'Hari Ini';

        labels.push([barisPertama, tglSingkat]);
        values.push(dailyTotalsMap[ymd] || 0);
        tooltipTitles.push(`${hariLengkap[dayIdx]}, ${d.getDate()} ${bulanSingkat[d.getMonth()]}`);
    }

    const sum7Days = values.reduce((acc, v) => acc + v, 0);
    const sumYesterday = values[5] || 0;
    const sumToday = values[6] || 0;
    const avg7Days = Math.round(sum7Days / 7);

    if (total7El) {
        total7El.textContent = `7 Hr: Rp ${sum7Days.toLocaleString('id-ID')}`;
    }

    if (summaryEl) {
        let diffHtml = '';
        if (sumYesterday > 0 && sumToday !== sumYesterday) {
            const pct = Math.round(((sumToday - sumYesterday) / sumYesterday) * 100);
            if (pct > 0) {
                diffHtml = ` · <span style="color:var(--semantic-red); font-weight:700;">naik ${pct}%</span>`;
            } else if (pct < 0) {
                diffHtml = ` · <span style="color:var(--semantic-green); font-weight:700;">turun ${Math.abs(pct)}%</span>`;
            }
        }
        summaryEl.innerHTML = `Hari ini Rp ${sumToday.toLocaleString('id-ID')} · Kemarin Rp ${sumYesterday.toLocaleString('id-ID')} · Rata-rata Rp ${avg7Days.toLocaleString('id-ID')}/hari${diffHtml}`;
    }

    const isDark = document.documentElement.getAttribute('data-theme') === 'dark';
    const todayBarColor = isDark ? '#818CF8' : '#4338CA';
    const otherBarColor = isDark ? 'rgba(129, 140, 248, 0.34)' : '#C7D2FE';
    const barColors = values.map((_, idx) => (idx === 6 ? todayBarColor : otherBarColor));

    if (kpiBarChartInstance) {
        kpiBarChartInstance.destroy();
    }

    kpiBarChartInstance = new window.Chart(canvas, {
        type: 'bar',
        data: {
            labels,
            datasets: [{
                data: values,
                backgroundColor: barColors,
                borderRadius: 6,
                maxBarThickness: 28,
                categoryPercentage: 0.78,
                barPercentage: 0.85
            }]
        },
        options: {
            responsive: true,
            maintainAspectRatio: false,
            plugins: {
                legend: { display: false },
                tooltip: {
                    displayColors: false,
                    callbacks: {
                        title: () => '',
                        label: (ctx) => {
                            const title = tooltipTitles[ctx.dataIndex] || '';
                            const nominal = Number(ctx.raw || 0).toLocaleString('id-ID');
                            return `${title}: Rp ${nominal}`;
                        }
                    }
                }
            },
            scales: {
                x: {
                    grid: { display: false },
                    ticks: {
                        autoSkip: false,
                        maxRotation: 0,
                        minRotation: 0,
                        padding: 4,
                        color: (ctx) => (ctx.index === 6
                            ? (isDark ? '#F6F5F2' : '#1B1A17')
                            : (isDark ? '#A8A39A' : '#5E5B54')),
                        font: (ctx) => ({
                            family: 'Plus Jakarta Sans',
                            size: 9.5,
                            weight: ctx.index === 6 ? '800' : '600',
                            lineHeight: 1.25
                        })
                    }
                },
                y: {
                    beginAtZero: true,
                    border: { display: false },
                    grid: { color: isDark ? '#33302B' : '#E3E0D8' },
                    ticks: {
                        maxTicksLimit: 4,
                        color: isDark ? '#A8A39A' : '#5E5B54',
                        font: { family: 'Plus Jakarta Sans', size: 10, weight: '600' },
                        callback: (val) => formatSumbuYCompact(val)
                    }
                }
            }
        }
    });
}

function renderGrafikKategori(safeTxs, bulanPrefix) {
    const canvas = document.getElementById('chartKategoriCanvas');
    const wrap = document.getElementById('chartKategoriWrap');
    const emptyEl = document.getElementById('chartKategoriEmpty');
    if (!canvas || !wrap || !emptyEl) return;

    const perKategori = {};
    safeTxs.filter(t => String(t.transaction_date || '').startsWith(bulanPrefix)).forEach(t => {
        const nama = mapKategori[t.category_id] || 'Lainnya';
        perKategori[nama] = (perKategori[nama] || 0) + safeFloat(t.amount);
    });

    const entries = Object.entries(perKategori).sort((a, b) => b[1] - a[1]);
    if (entries.length === 0 || !window.Chart) {
        wrap.style.display = 'none';
        emptyEl.style.display = 'block';
        if (kategoriChartInstance) {
            kategoriChartInstance.destroy();
            kategoriChartInstance = null;
        }
        return;
    }

    wrap.style.display = 'flex';
    emptyEl.style.display = 'none';
    const labels = entries.map(e => e[0]);
    const values = entries.map(e => e[1]);
    const palette = ['#4338CA', '#6366F1', '#818CF8', '#A5B4FC', '#5E5B54', '#9A5B00', '#137A4B'];
    const isDark = document.documentElement.getAttribute('data-theme') === 'dark';

    if (kategoriChartInstance) kategoriChartInstance.destroy();
    kategoriChartInstance = new window.Chart(canvas, {
        type: 'doughnut',
        data: {
            labels,
            datasets: [{
                data: values,
                backgroundColor: labels.map((_, i) => palette[i % palette.length]),
                borderWidth: 2,
                borderColor: isDark ? '#1E1D1A' : '#FFFFFF'
            }]
        },
        options: {
            responsive: true,
            maintainAspectRatio: false,
            cutout: '64%',
            plugins: {
                legend: {
                    position: 'right',
                    labels: {
                        color: isDark ? '#F6F5F2' : '#1B1A17',
                        boxWidth: 12,
                        padding: 12,
                        font: { family: 'Plus Jakarta Sans', size: 12, weight: '600' }
                    }
                },
                tooltip: {
                    callbacks: {
                        label: (ctx) => ` Rp ${Number(ctx.raw || 0).toLocaleString('id-ID')}`
                    }
                }
            }
        }
    });
}

async function updateDashboardBalance() {
    try {
        const userId = await getCurrentUserId();
        const now = new Date();
        const bulanPrefix = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
        const hariKe = Math.max(1, now.getDate());

        const [safeBudgets, safeTxs, safeAssets, safeIncomes] = await Promise.all([
            fetchAllRows(() => supabaseClient
                .from('budget')
                .select('*')
                .eq('user_id', userId)
                .order('created_at', { ascending: true })
                .order('id', { ascending: true })),
            fetchAllRows(() => supabaseClient
                .from('transactions')
                .select('*')
                .eq('user_id', userId)
                .order('transaction_date', { ascending: false })
                .order('id', { ascending: false })),
            fetchAllRows(() => supabaseClient
                .from('assets')
                .select('id, balance, gold_grams, gold_price_per_gram')
                .eq('user_id', userId)
                .order('created_at', { ascending: true })
                .order('id', { ascending: true })),
            fetchAllRows(() => supabaseClient
                .from('incomes')
                .select('id, amount, income_date')
                .eq('user_id', userId)
                .order('income_date', { ascending: false })
                .order('id', { ascending: false }))
        ]);

        const hariIni = getTanggalHariIni();
        const todayD = parseLocalDate(hariIni);
        const activeBudgets = safeBudgets.filter(b => isBudgetStillActive(b, hariIni));

        const totalModal = activeBudgets.reduce((sum, b) => sum + safeFloat(b.amount), 0);
        const totalPakai = hitungTotalTerpakaiUnik(activeBudgets, safeTxs);
        const totalPakaiHariIni = safeTxs
            .filter(t => String(t.transaction_date || '').substring(0, 10) === hariIni)
            .reduce((sum, t) => sum + safeFloat(t.amount), 0);
        const totalSisa = totalModal - totalPakai;
        const totalAset = safeAssets.reduce((sum, a) => {
            const val = typeof window.getEffectiveAssetBalance === 'function'
                ? window.getEffectiveAssetBalance(a)
                : safeFloat(a.balance);
            return sum + val;
        }, 0);

        const persenTotal = totalModal > 0 ? Math.max(0, Math.round((totalPakai / totalModal) * 100)) : 0;
        const statusTotal = getStatusWarna(persenTotal, totalSisa, 'active');

        const balEl = document.getElementById('total-balance');
        const modEl = document.getElementById('total-modal-info');
        const perEl = document.getElementById('total-persen-info');
        const periodEl = document.getElementById('period-info');
        const heroAssetEl = document.getElementById('hero-total-asset');

        if (balEl) balEl.innerText = `Rp ${totalSisa.toLocaleString('id-ID')}`;
        if (modEl) modEl.innerText = `Budget Aktif: Rp ${totalModal.toLocaleString('id-ID')}`;
        if (perEl) perEl.innerText = `${persenTotal}%`;
        if (periodEl) periodEl.innerText = `Terpakai: Rp ${totalPakai.toLocaleString('id-ID')} | Hari Ini: Rp ${totalPakaiHariIni.toLocaleString('id-ID')}`;
        if (heroAssetEl) heroAssetEl.innerHTML = `Rp ${totalAset.toLocaleString('id-ID')} &rarr;`;

        const fillEl = document.getElementById('total-progress-fill');
        if (fillEl) {
            fillEl.style.width = `${Math.min(100, persenTotal)}%`;
            fillEl.style.background = statusTotal.bar;
        }

        const txBulanIni = safeTxs
            .filter(t => String(t.transaction_date || '').startsWith(bulanPrefix))
            .reduce((sum, t) => sum + safeFloat(t.amount), 0);
        const incBulanIni = safeIncomes
            .filter(i => String(i.income_date || '').startsWith(bulanPrefix))
            .reduce((sum, i) => sum + safeFloat(i.amount), 0);
        const avgDaily = Math.round(txBulanIni / hariKe);

        let maxEndDate = null;
        activeBudgets.forEach(b => {
            const d = parseLocalDate(b.end_date);
            if (d && (!maxEndDate || d > maxEndDate)) maxEndDate = d;
        });
        const sisaHariPeriode = (maxEndDate && todayD)
            ? Math.max(1, Math.round((maxEndDate.getTime() - todayD.getTime()) / (1000 * 3600 * 24)) + 1)
            : 1;
        const safeDaily = totalSisa > 0 ? Math.round(totalSisa / sisaHariPeriode) : 0;
        const savingRate = incBulanIni > 0 ? Math.round(((incBulanIni - txBulanIni) / incBulanIni) * 100) : 0;

        const kpiAvgEl = document.getElementById('kpiAvgDaily');
        const kpiSafeEl = document.getElementById('kpiSafeDaily');
        const kpiDaysEl = document.getElementById('kpiDaysLeftSub');
        const kpiSavEl = document.getElementById('kpiSavingRate');
        const kpiBadgeEl = document.getElementById('kpiHealthBadge');

        if (kpiAvgEl) kpiAvgEl.textContent = `Rp ${avgDaily.toLocaleString('id-ID')}`;
        if (kpiSafeEl) kpiSafeEl.textContent = `Rp ${safeDaily.toLocaleString('id-ID')}`;
        if (kpiDaysEl) kpiDaysEl.textContent = activeBudgets.length > 0 ? `Sisa ${sisaHariPeriode} hari` : 'Belum ada budget';
        if (kpiSavEl) {
            kpiSavEl.textContent = `${savingRate}%`;
            kpiSavEl.style.color = savingRate < 0 ? 'var(--semantic-red)' : 'var(--semantic-green)';
        }
        if (kpiBadgeEl) {
            kpiBadgeEl.textContent = `${statusTotal.label} (${persenTotal}%)`;
            kpiBadgeEl.style.color = statusTotal.color;
            kpiBadgeEl.style.background = statusTotal.bg;
        }

        renderGrafikKpiBar(safeTxs);
        renderGrafikKategori(safeTxs, bulanPrefix);
    } catch (err) {
        console.error('Gagal memuat saldo & KPI:', err);
    }
}
window.updateDashboardBalance = updateDashboardBalance;

// ================= RIWAYAT TRANSAKSI (KELUAR & MASUK) =================
function switchSubRiwayat(mode = 'keluar') {
    const isKeluar = mode === 'keluar';
    document.getElementById('tabRiwayatKeluar')?.classList.toggle('active', isKeluar);
    document.getElementById('tabRiwayatMasuk')?.classList.toggle('active', !isKeluar);

    const pKeluar = document.getElementById('panelRiwayatKeluar');
    const pMasuk = document.getElementById('panelRiwayatMasuk');
    if (pKeluar) pKeluar.style.display = isKeluar ? 'block' : 'none';
    if (pMasuk) pMasuk.style.display = !isKeluar ? 'block' : 'none';

    if (!isKeluar && typeof window.muatDataPemasukan === 'function') {
        window.muatDataPemasukan();
    }
}

function bukaRiwayatDenganShortcut(jenis, el) {
    switchTab('riwayat', el || document.querySelector('.nav-item[data-tab="riwayat"]'));
    switchSubRiwayat('keluar');
    setPresetPeriodeTanggal(jenis);
}
window.bukaRiwayatDenganShortcut = bukaRiwayatDenganShortcut;

async function setPresetPeriodeTanggal(jenis) {
    const hariIni = getTanggalHariIni();
    const d = new Date();
    const filterMulai = document.getElementById('filterTanggalMulai');
    const filterAkhir = document.getElementById('filterTanggalAkhir');
    const judul = document.getElementById('judulRiwayat');

    document.getElementById('btnPresetHariIni')?.classList.toggle('active', jenis === 'hari-ini');
    document.getElementById('btnPreset7Hari')?.classList.toggle('active', jenis === '7-hari');
    document.getElementById('btnPresetBulanIni')?.classList.toggle('active', jenis === 'bulan-ini');
    document.getElementById('btnPresetBulanLalu')?.classList.toggle('active', jenis === 'bulan-lalu');
    if (!filterMulai || !filterAkhir) return;

    if (jenis === 'hari-ini') {
        filterMulai.value = hariIni;
        filterAkhir.value = hariIni;
        if (judul) judul.innerText = 'Riwayat (Hari Ini)';
    } else if (jenis === '7-hari') {
        d.setDate(d.getDate() - 6);
        filterMulai.value = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
        filterAkhir.value = hariIni;
        if (judul) judul.innerText = 'Riwayat (7 Hari)';
    } else if (jenis === 'bulan-ini') {
        const { start, end } = getRentangBulan(0);
        filterMulai.value = start;
        filterAkhir.value = end;
        if (judul) judul.innerText = 'Riwayat (Bulan Ini)';
    } else if (jenis === 'bulan-lalu') {
        const { start, end } = getRentangBulan(-1);
        filterMulai.value = start;
        filterAkhir.value = end;
        if (judul) judul.innerText = 'Riwayat (Bulan Lalu)';
    }
    await muatRiwayatTransaksi();
}
window.setPresetPeriodeTanggal = setPresetPeriodeTanggal;

async function muatMiniTransaksiHariIni() {
    const miniContainer = document.getElementById('miniListHariIni');
    if (!miniContainer) return;
    try {
        const userId = await getCurrentUserId();
        const { data, error } = await supabaseClient
            .from('transactions')
            .select('*')
            .eq('user_id', userId)
            .eq('transaction_date', getTanggalHariIni())
            .order('created_at', { ascending: false })
            .order('id', { ascending: false })
            .limit(4);
        if (error) throw error;

        const safeData = data || [];
        if (safeData.length === 0) {
            miniContainer.innerHTML = '<p style="font-size:0.8125rem; color:var(--text-secondary); text-align:center; padding:8px 0;">Belum ada transaksi hari ini.</p>';
            return;
        }

        miniContainer.innerHTML = safeData.map(t => {
            cachedTransactionsMap[t.id] = t;
            const katLabel = escapeHtml(mapKategori[t.category_id] || 'Lainnya');
            const noteLabel = escapeHtml(t.notes || 'Pengeluaran harian');
            return `<div class="tx-row">
                <div class="tx-left">
                    <div class="tx-avatar"><i class="fa-solid fa-arrow-up"></i></div>
                    <div style="min-width:0;">
                        <div class="tx-title">${katLabel}</div>
                        <div class="tx-note">${noteLabel}</div>
                    </div>
                </div>
                <div style="display:flex; align-items:center; gap:6px;">
                    <div class="tx-amount">-Rp ${safeFloat(t.amount).toLocaleString('id-ID')}</div>
                    <button type="button" data-action="edit-tx" data-id="${escapeHtml(t.id)}" class="btn-ghost btn-edit-soft tx-action-btn" title="Edit"><i class="fa-solid fa-pen"></i></button>
                </div>
            </div>`;
        }).join('');
    } catch (err) {
        console.error('Gagal memuat mini list:', err);
    }
}

async function muatRiwayatTransaksi() {
    const container = document.getElementById('listRiwayatContainer');
    const jumlahEl = document.getElementById('infoJumlahTransaksi');
    const totalEl = document.getElementById('infoTotalRiwayat');
    if (!container) return;

    const start = document.getElementById('filterTanggalMulai')?.value;
    const end = document.getElementById('filterTanggalAkhir')?.value;
    if (start && end && start > end) {
        return showToast('Tanggal mulai tidak boleh lebih besar dari tanggal akhir.', 'warning');
    }

    try {
        const userId = await getCurrentUserId();
        const safeData = await fetchAllRows(() => {
            let query = supabaseClient
                .from('transactions')
                .select('*')
                .eq('user_id', userId)
                .order('transaction_date', { ascending: false })
                .order('created_at', { ascending: false })
                .order('id', { ascending: false });
            if (start && end) query = query.gte('transaction_date', start).lte('transaction_date', end);
            return query;
        });

        const totalNominal = safeData.reduce((sum, t) => sum + safeFloat(t.amount), 0);
        if (jumlahEl) jumlahEl.textContent = `${safeData.length} transaksi`;
        if (totalEl) totalEl.textContent = `Total: Rp ${totalNominal.toLocaleString('id-ID')}`;

        if (safeData.length === 0) {
            container.innerHTML = '<p style="text-align:center; color:var(--text-secondary); font-size:0.8125rem; padding:24px 10px;">Tidak ada transaksi di rentang tanggal ini.</p>';
            return;
        }

        container.innerHTML = safeData.map(t => {
            cachedTransactionsMap[t.id] = t;
            const katLabel = escapeHtml(mapKategori[t.category_id] || 'Lainnya');
            const walletTag = (t.asset_id && mapDompet[t.asset_id]) ? `[${escapeHtml(mapDompet[t.asset_id].name)}]` : '';
            const tDate = String(t.transaction_date || '').substring(0, 10);
            const subLine = [walletTag, escapeHtml(t.notes || ''), tDate].filter(Boolean).join(' • ');
            return `<div class="tx-row">
                <div class="tx-left">
                    <div class="tx-avatar"><i class="fa-solid fa-arrow-up"></i></div>
                    <div style="min-width:0;">
                        <div class="tx-title">${katLabel}</div>
                        <div class="tx-note">${subLine}</div>
                    </div>
                </div>
                <div style="display:flex; align-items:center; gap:6px;">
                    <span class="tx-amount">-Rp ${safeFloat(t.amount).toLocaleString('id-ID')}</span>
                    <button type="button" data-action="edit-tx" data-id="${escapeHtml(t.id)}" class="btn-ghost btn-edit-soft tx-action-btn" title="Edit"><i class="fa-solid fa-pen"></i></button>
                    <button type="button" data-action="delete-tx" data-id="${escapeHtml(t.id)}" class="btn-ghost btn-danger-soft tx-action-btn" title="Hapus"><i class="fa-solid fa-trash"></i></button>
                </div>
            </div>`;
        }).join('');
    } catch (err) {
        container.innerHTML = '<p style="text-align:center; color:var(--semantic-red); font-size:0.8125rem;">Gagal mengambil data transaksi.</p>';
    }
}
window.muatRiwayatTransaksi = muatRiwayatTransaksi;

function bukaEditTransaksi(txId) {
    const tx = cachedTransactionsMap[txId];
    const modal = document.getElementById('modalEditTransaksi');
    if (!tx || !modal) return showToast('Data transaksi tidak ditemukan.', 'warning');

    document.getElementById('editTxId').value = tx.id;
    const nomInput = document.getElementById('editTxNominal');
    nomInput.value = String(safeFloat(tx.amount)).replace('.', ',');
    formatRupiahRealtime(nomInput);

    const katSelect = document.getElementById('editTxKategori');
    if (katSelect) {
        katSelect.value = tx.category_id || '';
        syncGlassSelect(katSelect);
    }

    const dompetSelect = document.getElementById('editTxDompet');
    if (dompetSelect) {
        dompetSelect.value = tx.asset_id || '';
        syncGlassSelect(dompetSelect);
    }

    document.getElementById('editTxTanggal').value = String(tx.transaction_date || getTanggalHariIni()).substring(0, 10);
    document.getElementById('editTxCatatan').value = tx.notes || '';
    modal.style.display = 'flex';
}
window.bukaEditTransaksi = bukaEditTransaksi;

async function hapusTransaksi(id, triggerBtn = null) {
    if (!await showConfirmDialog('Hapus transaksi pengeluaran ini? Saldo dompet dan budget akan dikembalikan.', 'Hapus Transaksi', 'Hapus')) return;

    await runWithLock(`delete-tx-${id}`, triggerBtn, async () => {
        try {
            const { error } = await supabaseClient.rpc('rpc_delete_expense', { p_tx_id: id });
            if (error) throw error;

            delete cachedTransactionsMap[id];
            showToast('Transaksi berhasil dihapus & saldo dikembalikan.', 'success');
            await muatRiwayatTransaksi();
            await muatMiniTransaksiHariIni();
            await syncSemuaTampilan();
        } catch (err) {
            showToast('Gagal menghapus: ' + err.message, 'error');
        }
    });
}
window.hapusTransaksi = hapusTransaksi;

// ================= LAPORAN & EKSPOR PDF / EXCEL =================
async function hitungSisaBudget() {
    const catEl = document.getElementById('laporanKategori');
    const tampilan = document.getElementById('tampilanBudget');
    if (!catEl || !tampilan) return;
    const catId = catEl.value;
    if (!catId) {
        tampilan.innerHTML = "<p style='text-align:center; color:var(--text-secondary);'>Pilih cakupan budget.</p>";
        return;
    }

    try {
        const userId = await getCurrentUserId();
        const [allBudgets, safeTxs] = await Promise.all([
            fetchAllRows(() => supabaseClient
                .from('budget')
                .select('*')
                .eq('user_id', userId)
                .order('created_at', { ascending: true })
                .order('id', { ascending: true })),
            fetchAllRows(() => supabaseClient
                .from('transactions')
                .select('*')
                .eq('user_id', userId)
                .order('transaction_date', { ascending: false })
                .order('id', { ascending: false }))
        ]);

        const safeBudgets = allBudgets.filter(b => catId === ALL_BUDGET_VALUE || String(b.category_id) === String(catId));
        if (safeBudgets.length === 0) {
            tampilan.innerHTML = "<p style='color:var(--semantic-red); font-weight:700; text-align:center;'>Belum ada target budget pada cakupan ini.</p>";
            return;
        }

        const totalBudget = safeBudgets.reduce((s, b) => s + safeFloat(b.amount), 0);
        const totalTerpakai = hitungTotalTerpakaiUnik(safeBudgets, safeTxs);
        const totalSisa = totalBudget - totalTerpakai;

        tampilan.innerHTML = `
            <div style="text-align:center; margin-bottom:8px;">
                <div style="font-size:0.75rem; color:var(--text-secondary);">Sisa Budget</div>
                <div style="font-size:1.375rem; font-weight:800; color:${totalSisa < 0 ? 'var(--semantic-red)' : 'var(--semantic-green)'};">Rp ${totalSisa.toLocaleString('id-ID')}</div>
            </div>
            <div style="display:flex; justify-content:space-between; font-size:0.75rem; color:var(--text-secondary);">
                <span>Target: Rp ${totalBudget.toLocaleString('id-ID')}</span>
                <span>Terpakai: Rp ${totalTerpakai.toLocaleString('id-ID')}</span>
            </div>`;
    } catch (err) {
        console.error(err);
    }
}
window.hitungSisaBudget = hitungSisaBudget;

async function downloadPDF() {
    const pdfStart = document.getElementById('pdfStartDate')?.value;
    const pdfEnd = document.getElementById('pdfEndDate')?.value;
    const catId = document.getElementById('laporanKategori')?.value || ALL_BUDGET_VALUE;
    if (!pdfStart || !pdfEnd) return showToast('Tentukan rentang tanggal laporan.', 'warning');
    if (pdfStart > pdfEnd) return showToast('Tanggal mulai tidak boleh melewati tanggal selesai.', 'warning');
    if (!window.jspdf) return showToast('Library PDF belum termuat.', 'error');

    const btn = document.getElementById('btnDownloadPDF');
    await runWithLock('export-pdf', btn, async () => {
        try {
            const { jsPDF } = window.jspdf;
            const userId = await getCurrentUserId();
            const safeTxs = await fetchAllRows(() => {
                let q = supabaseClient
                    .from('transactions')
                    .select('*')
                    .eq('user_id', userId)
                    .gte('transaction_date', pdfStart)
                    .lte('transaction_date', pdfEnd)
                    .order('transaction_date', { ascending: true })
                    .order('id', { ascending: true });
                if (catId !== ALL_BUDGET_VALUE) q = q.eq('category_id', catId);
                return q;
            });

            const doc = new jsPDF('p', 'mm', 'a4');
            doc.setFontSize(14);
            doc.text('LAPORAN PENGELUARAN DOMPT', 105, 18, { align: 'center' });
            doc.setFontSize(10);
            doc.text(`Periode: ${pdfStart} s/d ${pdfEnd}`, 15, 28);

            let total = 0;
            const rows = safeTxs.map((t, i) => {
                const amt = safeFloat(t.amount);
                total += amt;
                return [
                    i + 1,
                    String(t.transaction_date).substring(0, 10),
                    mapKategori[t.category_id] || 'Lainnya',
                    t.notes || '-',
                    `Rp ${amt.toLocaleString('id-ID')}`
                ];
            });

            doc.autoTable({
                startY: 34,
                head: [['No', 'Tanggal', 'Kategori', 'Catatan', 'Nominal']],
                body: rows.length ? rows : [['-', '-', 'Tidak ada data', '-', 'Rp 0']],
                foot: [['', '', '', 'TOTAL', `Rp ${total.toLocaleString('id-ID')}`]]
            });
            doc.save(`Laporan_Dompt_${pdfStart}.pdf`);
            showToast('Laporan PDF berhasil diunduh.', 'success');
        } catch (err) {
            showToast('Gagal ekspor PDF: ' + err.message, 'error');
        }
    });
}

async function downloadExcel() {
    const pdfStart = document.getElementById('pdfStartDate')?.value;
    const pdfEnd = document.getElementById('pdfEndDate')?.value;
    const catId = document.getElementById('laporanKategori')?.value || ALL_BUDGET_VALUE;
    if (!pdfStart || !pdfEnd) return showToast('Tentukan rentang tanggal laporan.', 'warning');
    if (pdfStart > pdfEnd) return showToast('Tanggal mulai tidak boleh melewati tanggal selesai.', 'warning');
    if (!window.XLSX) return showToast('Library Excel belum termuat.', 'error');

    const btn = document.getElementById('btnDownloadExcel');
    await runWithLock('export-excel', btn, async () => {
        try {
            const userId = await getCurrentUserId();
            const safeTxs = await fetchAllRows(() => {
                let q = supabaseClient
                    .from('transactions')
                    .select('*')
                    .eq('user_id', userId)
                    .gte('transaction_date', pdfStart)
                    .lte('transaction_date', pdfEnd)
                    .order('transaction_date', { ascending: true })
                    .order('id', { ascending: true });
                if (catId !== ALL_BUDGET_VALUE) q = q.eq('category_id', catId);
                return q;
            });

            const rows = safeTxs.map((t, i) => ({
                No: i + 1,
                Tanggal: String(t.transaction_date).substring(0, 10),
                Kategori: mapKategori[t.category_id] || 'Lainnya',
                Dompet: (t.asset_id && mapDompet[t.asset_id]) ? mapDompet[t.asset_id].name : '-',
                Catatan: t.notes || '-',
                Nominal: safeFloat(t.amount)
            }));
            const wb = window.XLSX.utils.book_new();
            window.XLSX.utils.book_append_sheet(
                wb,
                window.XLSX.utils.json_to_sheet(rows.length ? rows : [{ Info: 'Tidak ada data' }]),
                'Transaksi'
            );
            window.XLSX.writeFile(wb, `Laporan_Dompt_${pdfStart}.xlsx`);
            showToast('Laporan Excel berhasil diunduh.', 'success');
        } catch (err) {
            showToast('Gagal ekspor Excel: ' + err.message, 'error');
        }
    });
}

// ================= KATEGORI & BUDGET =================
async function muatKategori() {
    try {
        const userId = await getCurrentUserId();
        let data = await fetchAllRows(() => supabaseClient
            .from('categories')
            .select('*')
            .eq('user_id', userId)
            .order('created_at', { ascending: true })
            .order('id', { ascending: true }));

        if (!data || data.length === 0) {
            const { data: inserted } = await supabaseClient
                .from('categories')
                .insert(DEFAULT_CATEGORIES.map(name => ({ user_id: userId, name })))
                .select('*');
            if (inserted) data = inserted;
        }

        mapKategori = {};
        const safeData = data || [];
        ['kategori', 'editTxKategori', 'budgetKategori', 'hapusKategoriPilihan', 'resetBudgetKategori'].forEach(id => {
            const el = document.getElementById(id);
            if (el) {
                const prev = el.value;
                let html = '<option value="">-- Pilih Kategori --</option>';
                safeData.forEach(c => {
                    mapKategori[c.id] = c.name;
                    html += `<option value="${escapeHtml(c.id)}">${escapeHtml(c.name)}</option>`;
                });
                el.innerHTML = html;
                if (prev && mapKategori[prev]) el.value = prev;
                syncGlassSelect(el);
            }
        });

        const lapEl = document.getElementById('laporanKategori');
        if (lapEl) {
            let html = `<option value="${ALL_BUDGET_VALUE}">Semua Budget (Semua Kategori)</option>`;
            safeData.forEach(c => {
                html += `<option value="${escapeHtml(c.id)}">${escapeHtml(c.name)}</option>`;
            });
            lapEl.innerHTML = html;
            syncGlassSelect(lapEl);
        }

        const filtEl = document.getElementById('filterBudgetKategori');
        if (filtEl) {
            let html = '<option value="">Semua Kategori</option>';
            safeData.forEach(c => {
                html += `<option value="${escapeHtml(c.id)}">${escapeHtml(c.name)}</option>`;
            });
            filtEl.innerHTML = html;
            syncGlassSelect(filtEl);
        }

        const inputKat = document.getElementById('kategori');
        if (inputKat && safeData.length > 0 && !inputKat.value) {
            inputKat.value = safeData[0].id;
            syncGlassSelect(inputKat);
        }
    } catch (err) {
        console.error('Gagal memuat kategori:', err);
    }
}

async function muatBudgetAktif() {
    const listEl = document.getElementById('listBudgetAktif');
    if (!listEl) return;
    try {
        const userId = await getCurrentUserId();
        const hariIni = getTanggalHariIni();
        const filterCat = document.getElementById('filterBudgetKategori')?.value || '';
        const [allBudgets, txs] = await Promise.all([
            fetchAllRows(() => supabaseClient
                .from('budget')
                .select('*')
                .eq('user_id', userId)
                .order('end_date', { ascending: false })
                .order('id', { ascending: false })),
            fetchAllRows(() => supabaseClient
                .from('transactions')
                .select('*')
                .eq('user_id', userId)
                .order('transaction_date', { ascending: false })
                .order('id', { ascending: false }))
        ]);

        let safeBudgets = allBudgets || [];
        if (filterCat) safeBudgets = safeBudgets.filter(b => String(b.category_id) === String(filterCat));

        if (safeBudgets.length === 0) {
            listEl.innerHTML = '<p style="grid-column:span 2; text-align:center; font-size:0.8125rem; color:var(--text-secondary); padding:14px 0;">Belum ada target budget. Buka menu "Buat Target Budget Baru" di bawah.</p>';
            return;
        }

        listEl.innerHTML = safeBudgets.map(b => {
            const namaKatRaw = mapKategori[b.category_id] || 'Lainnya';
            const namaKatHtml = escapeHtml(namaKatRaw);
            const amt = safeFloat(b.amount);
            const terpakai = hitungTerpakaiUntukBudget(b, txs || []);
            const sisa = amt - terpakai;
            const persen = amt > 0 ? Math.max(0, Math.round((terpakai / amt) * 100)) : 0;
            const phase = getBudgetPhase(b, hariIni);
            const st = getStatusWarna(persen, sisa, phase);
            const startFmt = String(b.start_date || '').substring(0, 10);
            const sourceTag = phase === 'upcoming'
                ? ` • Mulai ${escapeHtml(startFmt)}`
                : (b.source_pocket_name ? ` • Pos: ${escapeHtml(b.source_pocket_name)}` : '');

            return `<div class="pocket-card ${phase === 'expired' ? 'expired' : ''}">
                <div>
                    <div style="display:flex; justify-content:space-between; align-items:center; gap:6px;">
                        <div class="pocket-icon">
                            <i class="fa-solid fa-bullseye"></i>
                        </div>
                        <button type="button" class="btn-ghost" data-action="topup-budget" data-id="${escapeHtml(b.id)}" data-name="${namaKatHtml}" data-source="${escapeHtml(b.source_pocket_name || '')}">+ Top Up</button>
                    </div>
                    <div class="pocket-name">${namaKatHtml}</div>
                    <div class="pocket-sisa" style="color:${st.color};">Rp ${sisa.toLocaleString('id-ID')}</div>
                    <div class="pocket-sub">${st.label}${sourceTag}</div>
                </div>
                <div>
                    <div class="pocket-bar"><div class="pocket-bar-fill" style="width:${Math.min(100, persen)}%; background:${st.bar};"></div></div>
                    <div class="pocket-sub" style="margin-top:6px;">${persen}% dari Rp ${amt.toLocaleString('id-ID')}</div>
                </div>
            </div>`;
        }).join('');
    } catch (err) {
        console.error('Gagal memuat budget aktif:', err);
    }
}

async function topUpBudget(budgetId, namaKategori, defaultSourcePocket = '', triggerBtn = null) {
    const inp = await showPromptDialog(
        `Masukkan nominal Top Up untuk ${namaKategori}:`,
        '50000',
        `Top Up ${namaKategori}`
    );
    if (!inp) return;
    const tambah = safeFloat(inp);
    if (tambah <= 0) return showToast('Nominal top up tidak valid.', 'warning');

    let sourcePocketToCut = null;
    if (defaultSourcePocket && typeof window.cekSisaPocketPemasukan === 'function') {
        const sisaPocket = window.cekSisaPocketPemasukan(defaultSourcePocket);
        const potongDariPocket = await showConfirmDialog(
            `Potong Top Up Rp ${tambah.toLocaleString('id-ID')} dari pos pemasukan "${defaultSourcePocket}" (Sisa: Rp ${sisaPocket.toLocaleString('id-ID')})?`,
            'Sumber Dana Top Up',
            'Ya, Potong Pos'
        );
        if (potongDariPocket) {
            sourcePocketToCut = defaultSourcePocket;
        }
    }

    await runWithLock(`topup-${budgetId}`, triggerBtn, async () => {
        try {
            const { error } = await supabaseClient.rpc('rpc_topup_budget', {
                p_budget_id: budgetId,
                p_add_amount: tambah,
                p_source_pocket_name: sourcePocketToCut
            });
            if (error) throw error;

            showToast(`Budget ${namaKategori} ditambah Rp ${tambah.toLocaleString('id-ID')}.`, 'success');
            await syncSemuaTampilan();
            if (typeof window.muatDataPemasukan === 'function') await window.muatDataPemasukan();
        } catch (err) {
            showToast('Gagal Top Up: ' + err.message, 'error');
        }
    });
}
window.topUpBudget = topUpBudget;

// ================= LOGIN, REGISTER, RESET PASSWORD =================
function clearLocalUserCache() {
    try {
        localStorage.removeItem('domptSavedEmail');
        localStorage.removeItem('myMoneySavedEmail');
        localStorage.removeItem('domptLastWallet');
    } catch (_) {}
}

function resetLoginFields() {
    const emailEl = document.getElementById('login-email');
    const passEl = document.getElementById('login-password');
    const eyeIcon = document.getElementById('pass-eye-icon');
    if (emailEl) emailEl.value = '';
    if (passEl) {
        passEl.value = '';
        passEl.type = 'password';
    }
    if (eyeIcon) eyeIcon.className = 'fa-solid fa-eye';
    setAuthMode('login');
}

function resetRuntimeAppState() {
    mapKategori = {};
    mapDompet = {};
    cachedTransactionsMap = {};
    formRequestKeys.clear();
    isBalanceHidden = true;

    if (kategoriChartInstance) {
        kategoriChartInstance.destroy();
        kategoriChartInstance = null;
    }
    if (kpiBarChartInstance) {
        kpiBarChartInstance.destroy();
        kpiBarChartInstance = null;
    }

    const balEl = document.getElementById('total-balance');
    const heroAssetEl = document.getElementById('hero-total-asset');
    const eyeIcon = document.getElementById('eye-icon');
    if (balEl) balEl.classList.add('hidden-amount');
    if (heroAssetEl) heroAssetEl.classList.add('hidden-amount');
    if (eyeIcon) eyeIcon.className = 'fa-solid fa-eye-slash';
}

function setAuthStatus(type, message) {
    const box = document.getElementById('auth-status-box');
    if (!box) return;
    box.className = 'auth-status-box' + (message ? ` ${type}` : '');
    box.textContent = message || '';
}

function setAuthMode(mode) {
    authMode = mode;
    document.getElementById('tabAuthLogin')?.classList.toggle('active', mode === 'login');
    document.getElementById('tabAuthRegister')?.classList.toggle('active', mode === 'register');
    const passGroup = document.getElementById('group-login-password');
    const submitBtn = document.getElementById('btnAuthSubmit');
    const forgotBtn = document.getElementById('btnForgotPassword');
    if (passGroup) passGroup.style.display = mode === 'forgot' ? 'none' : 'block';
    if (submitBtn) submitBtn.textContent = mode === 'register' ? 'Daftar Baru' : mode === 'forgot' ? 'Kirim Link Reset' : 'Masuk';
    if (forgotBtn) forgotBtn.textContent = mode === 'forgot' ? 'Kembali ke Masuk' : 'Lupa Password?';
}

function tutupBrankasApp() {
    isAppInitialized = false;
    clearLocalUserCache();
    resetRuntimeAppState();
    resetLoginFields();
    document.getElementById('section-login')?.classList.add('active');
    const mainWrap = document.getElementById('main-app-wrapper');
    const botNav = document.getElementById('bottom-nav');
    if (mainWrap) mainWrap.style.display = 'none';
    if (botNav) botNav.style.display = 'none';
}

function bukaBrankasApp(emailUser) {
    document.getElementById('section-login')?.classList.remove('active');
    const mainWrap = document.getElementById('main-app-wrapper');
    const botNav = document.getElementById('bottom-nav');
    if (mainWrap) mainWrap.style.display = 'block';
    if (botNav) botNav.style.display = 'grid';
    setAuthStatus('', '');

    const emailEl = document.getElementById('login-email');
    const passEl = document.getElementById('login-password');
    if (emailEl) emailEl.value = '';
    if (passEl) passEl.value = '';

    const cleanEmail = emailUser || 'user@dompt.app';
    const shortName = cleanEmail.split('@')[0];
    const initials = shortName.substring(0, 2).toUpperCase();

    const uDisp = document.getElementById('user-display');
    const uInit = document.getElementById('user-avatar-initials');
    const pInit = document.getElementById('profile-avatar-lg');
    const pName = document.getElementById('profile-name-display');
    const pMail = document.getElementById('profile-email-display');

    if (uDisp) uDisp.innerText = shortName;
    if (uInit) uInit.innerText = initials;
    if (pInit) pInit.innerText = initials;
    if (pName) pName.innerText = shortName;
    if (pMail) pMail.innerText = cleanEmail;

    if (!isAppInitialized) {
        isAppInitialized = true;
        switchTab('input', document.querySelector('.nav-item[data-tab="input"]'));
        inisialisasiAplikasi();
    }
}

async function cekSesiSistem() {
    if (!supabaseClient) {
        tutupBrankasApp();
        setAuthStatus('error', 'Library Supabase gagal dimuat. Pastikan koneksi internet aktif lalu muat ulang halaman.');
        return;
    }

    supabaseClient.auth.onAuthStateChange((event, session) => {
        if (event === 'PASSWORD_RECOVERY') {
            setTimeout(async () => {
                const newPass = await showPromptDialog(
                    'Masukkan password baru Anda (minimal 6 karakter):',
                    'Password baru...',
                    'Atur Ulang Password',
                    'password'
                );
                if (newPass && newPass.length >= 6) {
                    const { error } = await supabaseClient.auth.updateUser({ password: newPass });
                    if (error) showToast('Gagal mengganti password: ' + error.message, 'error');
                    else showToast('Password berhasil diperbarui!', 'success');
                } else if (newPass !== null) {
                    showToast('Password minimal 6 karakter.', 'warning');
                }
            }, 0);
        } else if (event === 'SIGNED_OUT') {
            tutupBrankasApp();
        } else if (event === 'SIGNED_IN' && session?.user) {
            bukaBrankasApp(session.user.email);
        }
    });

    try {
        const { data } = await supabaseClient.auth.getSession();
        if (data?.session?.user) bukaBrankasApp(data.session.user.email);
        else tutupBrankasApp();
    } catch (err) {
        tutupBrankasApp();
    }
}

async function handleAuthSubmit() {
    if (!supabaseClient) return setAuthStatus('error', 'Koneksi Supabase belum siap. Coba muat ulang halaman.');
    if (isAuthBusy) return;

    const email = (document.getElementById('login-email')?.value || '').trim().toLowerCase();
    const password = document.getElementById('login-password')?.value || '';
    if (!email) return setAuthStatus('error', 'Alamat email wajib diisi.');

    const submitBtn = document.getElementById('btnAuthSubmit');
    isAuthBusy = true;
    if (submitBtn) submitBtn.disabled = true;

    try {
        const basePath = window.location.origin + window.location.pathname.replace(/[^/]*$/, '');
        if (authMode === 'register') {
            if (password.length < 6) throw new Error('Password minimal 6 karakter.');
            const { data, error } = await supabaseClient.auth.signUp({
                email,
                password,
                options: { emailRedirectTo: `${basePath}verified.html` }
            });
            if (error) throw error;
            if (data?.session?.user) {
                bukaBrankasApp(data.user.email);
            } else {
                setAuthStatus('success', 'Pendaftaran berhasil! Cek Inbox/Spam email Anda untuk verifikasi sebelum masuk.');
            }
        } else if (authMode === 'forgot') {
            const { error } = await supabaseClient.auth.resetPasswordForEmail(email, {
                redirectTo: window.location.origin + window.location.pathname
            });
            if (error) throw error;
            setAuthStatus('success', `Link reset password dikirim ke ${email}.`);
        } else {
            if (!password) throw new Error('Password wajib diisi.');
            const { data, error } = await supabaseClient.auth.signInWithPassword({ email, password });
            if (error) throw error;
            clearLocalUserCache();
            bukaBrankasApp(data.user.email);
        }
    } catch (err) {
        setAuthStatus('error', err.message || 'Gagal memproses autentikasi.');
    } finally {
        isAuthBusy = false;
        if (submitBtn) submitBtn.disabled = false;
    }
}

// ================= INISIALISASI DATA & EVENT LISTENERS =================
async function inisialisasiAplikasi() {
    const { start, end } = getRentangBulan(0);
    if (document.getElementById('pdfStartDate')) document.getElementById('pdfStartDate').value = start;
    if (document.getElementById('pdfEndDate')) document.getElementById('pdfEndDate').value = end;
    setPresetBudgetBulanIni();

    await muatKategori();
    await syncSemuaTampilan();
    setHariIni();
    await muatMiniTransaksiHariIni();
    await setPresetPeriodeTanggal('hari-ini');
    if (typeof window.muatDataPemasukan === 'function') await window.muatDataPemasukan();
}

function bindEvents() {
    if (isEventsBound) return;
    isEventsBound = true;

    initTheme();
    initGlassDropdowns();
    initUniversalNumericInputs();
    clearLocalUserCache();
    resetLoginFields();

    document.getElementById('btnToggleTheme')?.addEventListener('click', () => {
        const current = document.documentElement.getAttribute('data-theme');
        applyTheme(current === 'dark' ? 'light' : 'dark');
        updateDashboardBalance();
    });

    document.getElementById('tabAuthLogin')?.addEventListener('click', () => { setAuthStatus('', ''); setAuthMode('login'); });
    document.getElementById('tabAuthRegister')?.addEventListener('click', () => { setAuthStatus('', ''); setAuthMode('register'); });
    document.getElementById('btnForgotPassword')?.addEventListener('click', () => {
        setAuthStatus('', '');
        setAuthMode(authMode === 'forgot' ? 'login' : 'forgot');
    });
    document.getElementById('btnAuthSubmit')?.addEventListener('click', handleAuthSubmit);

    ['login-email', 'login-password'].forEach(id => {
        document.getElementById(id)?.addEventListener('keydown', (e) => {
            if (e.key === 'Enter') {
                e.preventDefault();
                handleAuthSubmit();
            }
        });
    });

    document.getElementById('btnTogglePassword')?.addEventListener('click', () => {
        const inp = document.getElementById('login-password');
        const ic = document.getElementById('pass-eye-icon');
        if (!inp || !ic) return;
        inp.type = inp.type === 'password' ? 'text' : 'password';
        ic.className = inp.type === 'password' ? 'fa-solid fa-eye' : 'fa-solid fa-eye-slash';
    });

    document.getElementById('btnResendVerif')?.addEventListener('click', async () => {
        const email = (document.getElementById('login-email')?.value || '').trim().toLowerCase();
        if (!email) return setAuthStatus('error', 'Isi alamat email terlebih dahulu.');
        const basePath = window.location.origin + window.location.pathname.replace(/[^/]*$/, '');
        const { error } = await supabaseClient.auth.resend({
            type: 'signup',
            email,
            options: { emailRedirectTo: `${basePath}verified.html` }
        });
        if (error) setAuthStatus('error', error.message);
        else setAuthStatus('success', `Email verifikasi dikirim ulang ke ${email}.`);
    });

    document.getElementById('btnLogout')?.addEventListener('click', async () => {
        if (!await showConfirmDialog('Keluar dari akun ini?', 'Keluar Akun', 'Keluar')) return;
        try {
            await supabaseClient.auth.signOut();
        } catch (_) {}
        tutupBrankasApp();
    });

    document.getElementById('btnNavCatat')?.addEventListener('click', () => bukaModalCatat('keluar'));
    document.getElementById('btnTutupCatat')?.addEventListener('click', () => {
        document.getElementById('modalCatatTransaksi').style.display = 'none';
    });
    document.getElementById('modalCatatTransaksi')?.addEventListener('click', (e) => {
        if (e.target.id === 'modalCatatTransaksi') e.target.style.display = 'none';
    });
    document.getElementById('tabCatatKeluar')?.addEventListener('click', () => bukaModalCatat('keluar'));
    document.getElementById('tabCatatMasuk')?.addEventListener('click', () => bukaModalCatat('masuk'));

    document.getElementById('tabRiwayatKeluar')?.addEventListener('click', () => switchSubRiwayat('keluar'));
    document.getElementById('tabRiwayatMasuk')?.addEventListener('click', () => switchSubRiwayat('masuk'));

    document.getElementById('btnHeaderPocket')?.addEventListener('click', () => bukaTabKantongAset('aset'));
    document.getElementById('heroAssetStrip')?.addEventListener('click', () => bukaTabKantongAset('aset'));
    document.getElementById('subBtnBudget')?.addEventListener('click', () => switchSubKantong('budget'));
    document.getElementById('subBtnAset')?.addEventListener('click', () => switchSubKantong('aset'));

    document.getElementById('btnToggleBalance')?.addEventListener('click', toggleBalance);
    document.getElementById('btnPresetBudgetBulanIni')?.addEventListener('click', setPresetBudgetBulanIni);
    document.getElementById('btnShortcutRiwayat')?.addEventListener('click', () => bukaRiwayatDenganShortcut('hari-ini'));
    document.getElementById('filterBudgetKategori')?.addEventListener('change', muatBudgetAktif);
    document.getElementById('dompetTransaksi')?.addEventListener('change', (e) => {
        localStorage.setItem('domptLastWallet', e.target.value || '');
    });

    document.addEventListener('click', (e) => {
        const btn = e.target.closest('button[data-action]');
        if (!btn) return;
        const action = btn.dataset.action;
        const id = btn.dataset.id;
        if (action === 'edit-tx' && id) bukaEditTransaksi(id);
        else if (action === 'delete-tx' && id) hapusTransaksi(id, btn);
        else if (action === 'topup-budget' && id) topUpBudget(id, btn.dataset.name || 'Kategori', btn.dataset.source || '', btn);
    });

    if (typeof window.initAssetEvents === 'function') window.initAssetEvents();
    if (typeof window.initIncomeEvents === 'function') window.initIncomeEvents();

    // Form Catat Pengeluaran
    document.getElementById('formTransaksi')?.addEventListener('submit', async (e) => {
        e.preventDefault();
        const submitBtn = document.getElementById('btnSubmitExpense');
        const amount = safeFloat(document.getElementById('nominal').value);
        const tanggal = document.getElementById('tanggal').value || getTanggalHariIni();
        const kategori = document.getElementById('kategori').value;
        const assetId = document.getElementById('dompetTransaksi')?.value || null;
        const catatan = document.getElementById('catatan').value.trim();

        if (!amount || amount <= 0) return showToast('Nominal tidak boleh nol.', 'warning');
        if (!kategori) return showToast('Pilih kategori budget.', 'warning');

        if (assetId && mapDompet[assetId] && amount > mapDompet[assetId].balance) {
            const lanjut = await showConfirmDialog(
                `Saldo ${mapDompet[assetId].name} saat ini Rp ${mapDompet[assetId].balance.toLocaleString('id-ID')}, kurang dari pengeluaran Rp ${amount.toLocaleString('id-ID')}. Tetap lanjutkan (saldo akan menjadi minus)?`,
                'Saldo Dompet Tidak Cukup',
                'Tetap Catat'
            );
            if (!lanjut) return;
        }

        const sig = `${amount}|${kategori}|${tanggal}|${assetId || ''}|${catatan}`;
        const reqKey = getStickyRequestKey('exp', sig);

        await runWithLock('create-expense', submitBtn, async () => {
            try {
                await getCurrentUserId();
                const { error } = await supabaseClient.rpc('rpc_create_expense', {
                    p_amount: amount,
                    p_category_id: kategori,
                    p_transaction_date: tanggal,
                    p_asset_id: assetId || null,
                    p_notes: catatan,
                    p_request_key: reqKey
                });
                if (error) throw error;

                clearStickyRequestKey('exp');
                document.getElementById('nominal').value = '';
                document.getElementById('catatan').value = '';
                document.getElementById('modalCatatTransaksi').style.display = 'none';
                setHariIni();
                showToast(`Pengeluaran Rp ${amount.toLocaleString('id-ID')} tersimpan!`, 'success');

                await muatMiniTransaksiHariIni();
                await setPresetPeriodeTanggal('hari-ini');
                await syncSemuaTampilan();
            } catch (err) {
                showToast('Gagal menyimpan: ' + err.message, 'error');
            }
        });
    });

    // Modal Edit Pengeluaran
    document.getElementById('btnBatalEditTx')?.addEventListener('click', () => {
        document.getElementById('modalEditTransaksi').style.display = 'none';
    });
    document.getElementById('modalEditTransaksi')?.addEventListener('click', (e) => {
        if (e.target.id === 'modalEditTransaksi') e.target.style.display = 'none';
    });

    document.getElementById('formEditTransaksi')?.addEventListener('submit', async (e) => {
        e.preventDefault();
        const submitBtn = document.getElementById('btnSubmitEditTx');
        const txId = document.getElementById('editTxId').value;
        const nominalBaru = safeFloat(document.getElementById('editTxNominal').value);
        const kategoriBaru = document.getElementById('editTxKategori').value;
        const dompetBaru = document.getElementById('editTxDompet')?.value || null;
        const tanggalBaru = document.getElementById('editTxTanggal').value;
        const catatanBaru = document.getElementById('editTxCatatan').value.trim();

        if (!nominalBaru || nominalBaru <= 0) return showToast('Nominal harus lebih dari nol.', 'warning');
        if (!kategoriBaru) return showToast('Pilih kategori.', 'warning');

        await runWithLock(`edit-tx-${txId}`, submitBtn, async () => {
            try {
                await getCurrentUserId();
                const { error } = await supabaseClient.rpc('rpc_update_expense', {
                    p_tx_id: txId,
                    p_amount: nominalBaru,
                    p_category_id: kategoriBaru,
                    p_transaction_date: tanggalBaru,
                    p_asset_id: dompetBaru,
                    p_notes: catatanBaru
                });
                if (error) throw error;

                document.getElementById('modalEditTransaksi').style.display = 'none';
                showToast('Perubahan pengeluaran disimpan.', 'success');
                await muatMiniTransaksiHariIni();
                await muatRiwayatTransaksi();
                await syncSemuaTampilan();
            } catch (err) {
                showToast('Gagal menyimpan perubahan: ' + err.message, 'error');
            }
        });
    });

    // Form Target Budget Baru (Tolak periode bertumpuk pada kategori yang sama)
    document.getElementById('formBudget')?.addEventListener('submit', async (e) => {
        e.preventDefault();
        const submitBtn = document.getElementById('btnSubmitBudget');
        const budgetKategori = document.getElementById('budgetKategori').value;
        const sourcePocket = document.getElementById('budgetSourceIncomePocket')?.value || '';
        const cleanAmt = safeFloat(document.getElementById('budgetAmount').value);
        const sDate = document.getElementById('startDate').value;
        const eDate = document.getElementById('endDate').value;

        if (!budgetKategori || cleanAmt <= 0) return showToast('Lengkapi kategori dan nominal budget.', 'warning');
        if (!sDate || !eDate) return showToast('Tentukan tanggal mulai dan selesai budget.', 'warning');
        if (sDate > eDate) return showToast('Tanggal mulai tidak boleh melewati tanggal selesai.', 'warning');

        const sig = `${budgetKategori}|${cleanAmt}|${sDate}|${eDate}|${sourcePocket}`;
        const reqKey = getStickyRequestKey('bdg', sig);

        await runWithLock('create-budget', submitBtn, async () => {
            try {
                const userId = await getCurrentUserId();

                const existingBudgets = await fetchAllRows(() => supabaseClient
                    .from('budget')
                    .select('id, start_date, end_date')
                    .eq('user_id', userId)
                    .eq('category_id', budgetKategori)
                    .order('id', { ascending: true }));

                const overlap = existingBudgets.find(b => {
                    const bStart = String(b.start_date || '').substring(0, 10);
                    const bEnd = String(b.end_date || '').substring(0, 10);
                    return bStart <= eDate && bEnd >= sDate;
                });

                if (overlap) {
                    const namaKat = mapKategori[budgetKategori] || 'kategori ini';
                    return showToast(
                        `Budget untuk "${namaKat}" sudah ada pada periode bertumpuk (${String(overlap.start_date).substring(0, 10)} s/d ${String(overlap.end_date).substring(0, 10)}). Gunakan tombol "+ Top Up" pada kartu budget tersebut.`,
                        'warning',
                        5000
                    );
                }

                if (sourcePocket && typeof window.cekSisaPocketPemasukan === 'function') {
                    const sisaPocket = window.cekSisaPocketPemasukan(sourcePocket);
                    if (cleanAmt > sisaPocket) {
                        const lanjut = await showConfirmDialog(
                            `Nominal Rp ${cleanAmt.toLocaleString('id-ID')} melebihi sisa pos "${sourcePocket}" (Rp ${sisaPocket.toLocaleString('id-ID')}). Tetap lanjutkan?`,
                            'Saldo Pos Pemasukan Kurang',
                            'Tetap Simpan'
                        );
                        if (!lanjut) return;
                    }
                }

                const { error } = await supabaseClient.rpc('rpc_create_budget', {
                    p_category_id: budgetKategori,
                    p_amount: cleanAmt,
                    p_start_date: sDate,
                    p_end_date: eDate,
                    p_source_pocket_name: sourcePocket || null,
                    p_request_key: reqKey
                });
                if (error) throw error;

                clearStickyRequestKey('bdg');
                document.getElementById('budgetAmount').value = '';
                showToast('Target budget berhasil disimpan!', 'success');
                await syncSemuaTampilan();
                if (typeof window.muatDataPemasukan === 'function') await window.muatDataPemasukan();
            } catch (err) {
                showToast('Gagal menyimpan budget: ' + err.message, 'error');
            }
        });
    });

    // Kelola Kategori
    document.getElementById('formTambahKategori')?.addEventListener('submit', async (e) => {
        e.preventDefault();
        const submitBtn = document.getElementById('btnSubmitKategori');
        const nama = document.getElementById('namaKategoriBaru').value.trim();
        if (!nama) return;

        await runWithLock('create-category', submitBtn, async () => {
            try {
                const userId = await getCurrentUserId();
                const exists = Object.values(mapKategori).some(k => k.toLowerCase() === nama.toLowerCase());
                if (exists) return showToast(`Kategori "${nama}" sudah ada.`, 'warning');

                const { error } = await supabaseClient.from('categories').insert([{ user_id: userId, name: nama }]);
                if (error) throw error;
                document.getElementById('namaKategoriBaru').value = '';
                await muatKategori();
                await muatBudgetAktif();
                showToast(`Kategori "${nama}" ditambahkan!`, 'success');
            } catch (err) {
                showToast('Gagal menambah kategori: ' + err.message, 'error');
            }
        });
    });

    document.getElementById('btnHapusKategori')?.addEventListener('click', async () => {
        const btn = document.getElementById('btnHapusKategori');
        const catId = document.getElementById('hapusKategoriPilihan').value;
        if (!catId) return showToast('Pilih kategori terlebih dahulu.', 'warning');

        await runWithLock(`delete-cat-${catId}`, btn, async () => {
            try {
                const userId = await getCurrentUserId();
                const [{ count: txCount }, { count: bdgCount }] = await Promise.all([
                    supabaseClient.from('transactions').select('id', { count: 'exact', head: true }).eq('user_id', userId).eq('category_id', catId),
                    supabaseClient.from('budget').select('id', { count: 'exact', head: true }).eq('user_id', userId).eq('category_id', catId)
                ]);

                if ((txCount || 0) > 0 || (bdgCount || 0) > 0) {
                    return showToast(
                        `Kategori tidak dapat dihapus karena masih digunakan oleh ${txCount || 0} transaksi dan ${bdgCount || 0} budget.`,
                        'warning',
                        4200
                    );
                }

                if (!await showConfirmDialog('Hapus kategori ini secara permanen?', 'Hapus Kategori', 'Hapus')) return;

                const { error } = await supabaseClient.from('categories').delete().eq('id', catId).eq('user_id', userId);
                if (error) throw error;
                await muatKategori();
                await muatBudgetAktif();
                showToast('Kategori dihapus!', 'success');
            } catch (err) {
                showToast('Gagal menghapus: ' + err.message, 'error');
            }
        });
    });

    // Laporan & Filter Riwayat
    document.getElementById('laporanKategori')?.addEventListener('change', hitungSisaBudget);
    document.getElementById('btnDownloadPDF')?.addEventListener('click', downloadPDF);
    document.getElementById('btnDownloadExcel')?.addEventListener('click', downloadExcel);

    document.getElementById('filterTanggalMulai')?.addEventListener('change', muatRiwayatTransaksi);
    document.getElementById('filterTanggalAkhir')?.addEventListener('change', muatRiwayatTransaksi);
    document.getElementById('btnPresetHariIni')?.addEventListener('click', () => setPresetPeriodeTanggal('hari-ini'));
    document.getElementById('btnPreset7Hari')?.addEventListener('click', () => setPresetPeriodeTanggal('7-hari'));
    document.getElementById('btnPresetBulanIni')?.addEventListener('click', () => setPresetPeriodeTanggal('bulan-ini'));
    document.getElementById('btnPresetBulanLalu')?.addEventListener('click', () => setPresetPeriodeTanggal('bulan-lalu'));

    // Reset Budget & Hapus Masal
    document.getElementById('btnResetBudget')?.addEventListener('click', async () => {
        const btn = document.getElementById('btnResetBudget');
        const katId = document.getElementById('resetBudgetKategori').value;
        if (!katId) return showToast('Pilih kategori terlebih dahulu.', 'warning');
        if (!await showConfirmDialog('Reset semua target budget pada kategori ini? Alokasi dari pos pemasukan juga akan dikembalikan.', 'Reset Budget', 'Reset')) return;

        await runWithLock(`reset-budget-${katId}`, btn, async () => {
            try {
                await getCurrentUserId();
                const { error } = await supabaseClient.rpc('rpc_reset_budget_by_category', {
                    p_category_id: katId
                });
                if (error) throw error;

                await syncSemuaTampilan();
                if (typeof window.muatDataPemasukan === 'function') await window.muatDataPemasukan();
                showToast('Target budget di-reset & alokasi pos pemasukan dikembalikan!', 'success');
            } catch (err) {
                showToast('Gagal mereset budget: ' + err.message, 'error');
            }
        });
    });

    document.getElementById('btnHapusMasal')?.addEventListener('click', async () => {
        const btn = document.getElementById('btnHapusMasal');
        const start = document.getElementById('hapusMasalMulai')?.value;
        const end = document.getElementById('hapusMasalAkhir')?.value;
        if (!start || !end) return showToast('Tentukan rentang tanggal terlebih dahulu.', 'warning');
        if (start > end) return showToast('Tanggal mulai tidak boleh melewati tanggal akhir.', 'warning');
        if (!await showConfirmDialog(`Hapus permanen semua transaksi dari ${start} s/d ${end} (saldo dompet terkait akan dikembalikan)?`, 'Hapus Masal', 'Hapus')) return;

        await runWithLock('bulk-delete-expenses', btn, async () => {
            try {
                await getCurrentUserId();
                const { data, error } = await supabaseClient.rpc('rpc_bulk_delete_expenses', {
                    p_start: start,
                    p_end: end
                });
                if (error) throw error;

                await setPresetPeriodeTanggal('hari-ini');
                await muatMiniTransaksiHariIni();
                await syncSemuaTampilan();
                showToast(`${data?.deleted_count ?? 0} transaksi berhasil dihapus & saldo dompet dikembalikan.`, 'success');
            } catch (err) {
                showToast('Gagal menghapus masal: ' + err.message, 'error');
            }
        });
    });

    // Navigasi Bawah (4 Tab)
    document.querySelectorAll('.nav-item').forEach(item => {
        item.addEventListener('click', () => {
            const tab = item.getAttribute('data-tab');
            const shortcut = item.getAttribute('data-shortcut');
            if (shortcut) bukaRiwayatDenganShortcut(shortcut, item);
            else if (tab) switchTab(tab, item);
        });
    });
}

function startDomptApp() {
    bindEvents();
    cekSesiSistem();
}

if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', startDomptApp);
} else {
    startDomptApp();
}