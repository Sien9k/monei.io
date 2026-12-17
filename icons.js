// ============================================================================
// DOMPT — ICONS.JS (ilustrasi ikon dompet & aset, dipilih sesuai kategori)
// ============================================================================
const ART = (() => {
    const wrap = (c1, c2, body) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${c1}"/><stop offset="1" stop-color="${c2}"/></linearGradient></defs><rect width="64" height="64" rx="18" fill="url(#g)"/><circle cx="52" cy="10" r="20" fill="#fff" opacity=".28"/><ellipse cx="32" cy="52" rx="20" ry="3.5" fill="#23302E" opacity=".12"/>${body}</svg>`;
    const wheel = (x, y) => `<circle cx="${x}" cy="${y}" r="7" fill="#3E4C59"/><circle cx="${x}" cy="${y}" r="3" fill="#E6ECF0"/>`;
    const bar = (x, y) => `<path d="M${x + 4} ${y}h14l4 11H${x}z" fill="#F4C24F"/><path d="M${x + 4} ${y}h14l1 3H${x + 3}z" fill="#FFE39A"/>`;
    return {
        bank: wrap('#E3EEFB', '#C4DAF4', '<path d="M32 11 52 23H12z" fill="#4E7FB8"/><g fill="#fff"><rect x="16" y="26" width="6" height="18" rx="1.5"/><rect x="29" y="26" width="6" height="18" rx="1.5"/><rect x="42" y="26" width="6" height="18" rx="1.5"/></g><rect x="12" y="45" width="40" height="6" rx="2" fill="#4E7FB8"/><circle cx="32" cy="19" r="2.5" fill="#FFE39A"/>'),
        ewallet: wrap('#EEE8FB', '#D8CCF3', '<rect x="19" y="10" width="26" height="42" rx="6" fill="#7A68B5"/><rect x="22" y="15" width="20" height="30" rx="2" fill="#fff"/><rect x="25" y="23" width="14" height="10" rx="3" fill="#A796DA"/><circle cx="35" cy="28" r="2" fill="#FFE39A"/><circle cx="32" cy="48.5" r="1.8" fill="#fff"/>'),
        cash: wrap('#E4F3E6', '#C5E4CB', '<rect x="14" y="17" width="38" height="23" rx="4" fill="#8FC79B" transform="rotate(-9 33 28)"/><rect x="11" y="25" width="40" height="24" rx="4" fill="#4F9A68"/><circle cx="31" cy="37" r="7" fill="#DDF0E1"/><circle cx="17" cy="37" r="2" fill="#DDF0E1"/><circle cx="45" cy="37" r="2" fill="#DDF0E1"/>'),
        bibit: wrap('#E6F5E9', '#C3E6CE', '<path d="M20 38h24l-3 13H23z" fill="#C98A62"/><rect x="18" y="35" width="28" height="6" rx="2" fill="#DDA27C"/><path d="M32 36V21" stroke="#3F8A57" stroke-width="3.5" stroke-linecap="round"/><path d="M32 27C20 29 15 21 15 15c10-1 17 3 17 12z" fill="#58AD72"/><path d="M32 22c0-9 7-13 17-12 0 8-6 15-17 12z" fill="#7BC58D"/>'),
        emas: wrap('#FFF6DC', '#F8E3A6', `<g stroke="#C9922A" stroke-width="1">${bar(10, 37)}${bar(32, 37)}${bar(21, 24)}</g><path d="M47 14l2 5 5 2-5 2-2 5-2-5-5-2 5-2z" fill="#fff"/>`),
        saham: wrap('#E2F2F3', '#BFE0E3', '<g fill="#6BAEB6"><rect x="13" y="36" width="9" height="14" rx="2"/><rect x="27" y="29" width="9" height="21" rx="2"/><rect x="41" y="21" width="9" height="29" rx="2"/></g><path d="M13 29 27 20l9 5 14-14" fill="none" stroke="#2F6F78" stroke-width="3.5" stroke-linecap="round" stroke-linejoin="round"/><path d="M42 11h9v9" fill="none" stroke="#2F6F78" stroke-width="3.5" stroke-linecap="round" stroke-linejoin="round"/>'),
        tabungan: wrap('#FCE9EF', '#F6CEDB', '<rect x="19" y="40" width="6" height="11" rx="2" fill="#D9819B"/><rect x="39" y="40" width="6" height="11" rx="2" fill="#D9819B"/><ellipse cx="31" cy="34" rx="19" ry="14" fill="#EC9DB3"/><circle cx="47" cy="34" r="8" fill="#F3B5C6"/><circle cx="45" cy="34" r="1.5" fill="#A64F6B"/><circle cx="50" cy="34" r="1.5" fill="#A64F6B"/><path d="M36 22l8-5 1 10z" fill="#D9819B"/><circle cx="39" cy="29" r="1.8" fill="#4A2A35"/><circle cx="27" cy="13" r="6" fill="#F4C24F"/><rect x="21" y="23" width="12" height="3" rx="1.5" fill="#A64F6B"/>'),
        brankas: wrap('#E8ECF0', '#CDD5DD', '<rect x="12" y="13" width="40" height="37" rx="5" fill="#64778A"/><rect x="17" y="18" width="30" height="27" rx="3" fill="#8598AA"/><circle cx="32" cy="31.5" r="8" fill="#E6ECF0"/><path d="M32 25v13M25.5 31.5h13" stroke="#64778A" stroke-width="2"/>'),
        dompet: wrap('#E4EFEC', '#C6E0DA', '<rect x="17" y="13" width="28" height="16" rx="3" fill="#8FC79B" transform="rotate(-8 31 21)"/><rect x="11" y="21" width="42" height="30" rx="7" fill="#47736B"/><rect x="36" y="30" width="19" height="13" rx="5" fill="#6FA399"/><circle cx="43" cy="36.500" r="2.800" fill="#F4C24F"/>'),
        belanja: wrap('#FBEDE4', '#F4D6C2', '<path d="M23 26v-5a9 9 0 0 1 18 0v5" fill="none" stroke="#A86643" stroke-width="3.5"/><path d="M15 24h34l-3 27H18z" fill="#D9926C"/><circle cx="32" cy="37" r="5" fill="#FBEDE4"/>'),
        makan: wrap('#FFF0DC', '#FADBAE', '<path d="M11 32h42a21 18 0 0 1-42 0z" fill="#D9823F"/><path d="M15 32a17 12 0 0 1 34 0z" fill="#FFF7EA"/><g stroke="#C9922A" stroke-width="3" fill="none" stroke-linecap="round"><path d="M25 14c-4 4 4 5 0 10M36 11c-4 4 4 6 0 11"/></g>'),
        transport: wrap('#E6EEF9', '#CADAF0', '<rect x="17" y="13" width="23" height="38" rx="4" fill="#5C7FB0"/><rect x="21" y="18" width="15" height="11" rx="2" fill="#E6EEF9"/><path d="M40 27h5v16a3 3 0 0 0 6 0V23l-6-6" fill="none" stroke="#3E5A83" stroke-width="3" stroke-linecap="round"/>'),
        tagihan: wrap('#F0ECFA', '#DBD3F0', '<path d="M18 11h28v40l-5-3-4 3-5-3-5 3-4-3-5 3z" fill="#fff"/><g stroke="#8A7BC0" stroke-width="3" stroke-linecap="round"><path d="M24 20h16M24 27h16M24 34h9"/></g><circle cx="42" cy="39" r="6" fill="#F4C24F"/>'),
        motor: wrap('#FCE8E5', '#F5CCC5', `<path d="M17 41 27 28h12l8 13H34z" fill="#C8584B"/><path d="M38 28l-3-9h8" fill="none" stroke="#3E4C59" stroke-width="3" stroke-linecap="round"/><rect x="21" y="25" width="15" height="5" rx="2.500" fill="#3E4C59"/>${wheel(17, 43)}${wheel(47, 43)}`),
        mobil: wrap('#E2F0FA', '#C2DFF2', `<path d="M17 31l5-11h19l7 11z" fill="#3F7FAE"/><path d="M22 30l3-7h7v7zm12-7h6l4 7H34z" fill="#E2F0FA"/><rect x="10" y="29" width="44" height="14" rx="6" fill="#4F96C7"/>${wheel(20, 43)}${wheel(44, 43)}`),
        laptop: wrap('#E9EDF2', '#D0D8E2', '<rect x="16" y="15" width="32" height="25" rx="3" fill="#4C5B6B"/><rect x="19" y="18" width="26" height="19" rx="1" fill="#8FC3E8"/><path d="M9 42h46l-3 7H12z" fill="#7C8B9B"/><rect x="27" y="42" width="10" height="2.500" rx="1" fill="#E9EDF2"/>'),
        rumah: wrap('#E8F4EC', '#CBE6D5', '<path d="M17 29h30v22H17z" fill="#fff"/><path d="M10 31 32 12l22 19z" fill="#C8695A"/><rect x="27" y="37" width="10" height="14" rx="2" fill="#7B5B47"/><rect x="39" y="34" width="6" height="6" fill="#8FC3E8"/>'),
        barang: wrap('#F6EEE3', '#E9D9C2', '<path d="M32 14l20 9-20 9-20-9z" fill="#E2B57F"/><path d="M12 23l20 9v20l-20-9z" fill="#C8935B"/><path d="M52 23l-20 9v20l20-9z" fill="#A97846"/>')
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
