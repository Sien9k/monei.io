// ============================================================================
// DOMPT — ICONS.JS (ilustrasi ikon dompet & aset, dipilih sesuai kategori)
// ============================================================================
const ART = (() => {
    const ikon = (latar, warna, body) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 48 48"><rect width="48" height="48" rx="14" fill="${latar}"/><g transform="translate(12 12)" fill="none" stroke="${warna}" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">${body}</g></svg>`;
    const roda = '<circle cx="6.5" cy="17" r="2"/><circle cx="17.5" cy="17" r="2"/>';
    return {
        bank: ikon('#E8F0FE', '#2457C5', '<path d="M3 9l9-6 9 6zM5 12v6M10 12v6M14 12v6M19 12v6M3 21h18"/>'),
        ewallet: ikon('#F1ECFE', '#6941C6', '<rect x="6" y="2" width="12" height="20" rx="3"/><path d="M10.5 18.5h3M9.5 10l2 2 3.5-4"/>'),
        cash: ikon('#E6F6EC', '#1F7A45', '<rect x="2" y="6" width="20" height="12" rx="2"/><circle cx="12" cy="12" r="3"/><path d="M5.5 12h.01M18.5 12h.01"/>'),
        bibit: ikon('#E3F7F1', '#0F7A63', '<path d="M12 21v-9M12 14C7 14 4 11 4 6c5 0 8 3 8 8zM12 12c0-5 3-8 8-8 0 5-3 8-8 8zM7 21h10"/>'),
        emas: ikon('#FFF4D1', '#946200', '<path d="M8.5 6h7l2 6h-11zM3.5 14h7l2 6h-11zM13.5 14h7l2 6h-11z"/>'),
        saham: ikon('#E2F5F8', '#0B7C90', '<path d="M3 17l6-6 4 4 8-8M15 7h6v6"/>'),
        tabungan: ikon('#FDECF2', '#B3365F', '<path d="M19 9c1 1 1.500 2 1.700 3H22v3h-2l-2 3v3h-3v-2h-4v2H8v-3c-2-1-4-3-4-6 0-3.500 3-6 7.500-6 2 0 3.500.3 5 1L20 4zM15.500 11h.01"/>'),
        brankas: ikon('#ECEFF3', '#475467', '<rect x="3" y="3" width="18" height="16" rx="2.500"/><circle cx="12" cy="11" r="3.500"/><path d="M12 7.500v2M6 19v2M18 19v2"/>'),
        dompet: ikon('#E2F5F8', '#0B7C90', '<path d="M19 8V6a2 2 0 0 0-2-2H5a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-8a2 2 0 0 0-2-2H5a2 2 0 0 1-2-2M16.500 14h.01"/>'),
        belanja: ikon('#FCEEE6', '#A5501F', '<path d="M5 8h14l-1 13H6zM9 10V7a3 3 0 0 1 6 0v3"/>'),
        makan: ikon('#FFF0E0', '#A85500', '<path d="M6 3v6a2 2 0 0 0 4 0V3M8 3v18M17 21V3c-3 2-4 5-4 9h4"/>'),
        transport: ikon('#E8EEFC', '#3A55A4', '<path d="M5 21V5a2 2 0 0 1 2-2h6a2 2 0 0 1 2 2v16M3 21h14M8 7h4M15 11h2a2 2 0 0 1 2 2v3a1.500 1.500 0 0 0 3 0V9l-3-3"/>'),
        tagihan: ikon('#F1ECFE', '#6941C6', '<path d="M5 3h14v18l-2.300-1.500L14.300 21 12 19.500 9.700 21l-2.400-1.500L5 21zM9 8h6M9 12h6M9 16h3"/>'),
        motor: ikon('#FDECEA', '#B42318', `${roda}<path d="M6.500 17l4-6h5l2 6M9 11H6M14 11l-1.500-5H16"/>`),
        mobil: ikon('#E6F2FB', '#1D6299', '<path d="M4 17v-5l2-5h12l2 5v5zM4 12h16M7 17v2M17 17v2M7.500 14.500h.01M16.500 14.500h.01"/>'),
        laptop: ikon('#ECEFF3', '#475467', '<rect x="4" y="5" width="16" height="11" rx="1.500"/><path d="M2 19h20"/>'),
        rumah: ikon('#E6F6EC', '#1F7A45', '<path d="M3 11l9-7 9 7M5 10v10h14V10M10 20v-6h4v6"/>'),
        barang: ikon('#F6EFE4', '#85591C', '<path d="M12 3l8 4.500v9L12 21l-8-4.500v-9zM4 7.500l8 4.500 8-4.500M12 12v9"/>')
    };
})();

const ART_BY_ICON = {
    'fa-building-columns': 'bank', 'fa-mobile-screen': 'ewallet', 'fa-money-bill-wave': 'cash', 'fa-seedling': 'bibit',
    'fa-coins': 'emas', 'fa-chart-line': 'saham', 'fa-piggy-bank': 'tabungan', 'fa-vault': 'brankas',
    'fa-utensils': 'makan', 'fa-gas-pump': 'transport', 'fa-file-invoice': 'tagihan', 'fa-motorcycle': 'motor',
    'fa-car': 'mobil', 'fa-laptop': 'laptop', 'fa-house': 'rumah'
};
// Jika ikon masih bawaan, tebak dari nama. Urutan penting: "Gold Mandiri" = emas, bukan bank.
const ART_BY_NAME = [
    [/gold|emas|antam|pegadaian/i, 'emas'], [/bibit|reksa/i, 'bibit'], [/saham|stock|ajaib|stockbit/i, 'saham'],
    [/\b(dana|gopay|ovo|shopeepay|linkaja|e-?wallet)\b/i, 'ewallet'],
    [/bank|\b(bca|bri|bni|btn|bsi|mandiri|jago|seabank|cimb|permata|blu)\b/i, 'bank'],
    [/tunai|cash/i, 'cash'], [/tabung|darurat/i, 'tabungan'], [/motor/i, 'motor'], [/mobil/i, 'mobil'],
    [/laptop|hp|ponsel|komputer/i, 'laptop'], [/rumah|tanah/i, 'rumah'], [/makan|jajan/i, 'makan']
];
function artKey(item, fallback = 'dompet') {
    if (ART_BY_ICON[item.icon]) return ART_BY_ICON[item.icon];
    const hit = ART_BY_NAME.find(([re]) => re.test(item.name || ''));
    if (hit) return hit[1];
    return item.icon === 'fa-bag-shopping' ? 'belanja' : fallback;
}
function artImg(key) {
    return `<img src="data:image/svg+xml,${encodeURIComponent(ART[key])}" alt="" class="asset-img">`;
}
