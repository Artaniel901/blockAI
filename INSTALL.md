# blockAI Lite 0.12.3

Seluruh file yang dibutuhkan untuk menjalankan **blockAI Lite** berada di dalam folder `blockAI-lite`.

## Cara Memperbarui di Chrome
1. Buka `chrome://extensions/` di profil Chrome yang memakai blockAI.
2. Klik **Reload (↻)** pada kartu **blockAI Lite**, lalu **Refresh (F5)** halaman yang sedang dibuka.

Pengaturan dan daftar "Situs ini aman" tetap tersimpan selama folder ekstensinya sama. Kalau memuat folder lain lewat **Load unpacked**, Chrome menganggapnya ekstensi baru dan data itu tidak ikut pindah.

## Yang Baru di 0.12.3
- Peringatan phishing untuk merek Indonesia: BCA, BRI, Bank Mandiri, BNI, BSI, DANA, OVO, GoPay, Tokopedia, dan Shopee.
- Peringatan untuk domain tiruan yang memakai huruf Cyrillic/Yunani mirip Latin, seperti `pаypal.com`. Domain internasional asli tetap tidak diperingatkan.
- File eksekusi dari lokasi unggahan bebas (`raw.githubusercontent.com` dan jalur `/raw/` di GitHub/GitLab) kini diperingatkan. Unduhan rilis resmi di `github.com` tetap dianggap aman.
- Domain tiruan pengalih seperti `evilfacebook.com` tidak lagi diperlakukan sebagai pengalih tepercaya.

Tes: `node --test tests/` dari folder ini.

## Fitur yang Aktif
- **Anti-Adblock Defuser (`anti-adblock.js` + `content.js`)**:
  - Memalsukan variabel detektor global (`window.adsbygoogle.loaded = true`, `canRunAds = true`, `isAdBlockActive = false`, `BlockAdBlock` / `FuckAdBlock`).
  - Memalsukan respons jaringan `200 OK` pada probe skrip iklan (`fetch` / `XMLHttpRequest` / `<script onerror>` ke `pagead2.googlesyndication.com`, `doubleclick.net`, `ads.js`) agar skrip pendeteksi adblock mengira iklan berhasil dimuat.
  - Memalsukan dimensi elemen umpan (*bait elements* seperti `.adsbygoogle`, `.adsbox`, `.ad-banner`) agar pengecekan `offsetHeight === 0` atau `getComputedStyle(el).display === 'none'` tidak memicu layar kunci.
  - Secara otomatis menghapus modal popup **"Ads Blocker Detected!!!"** di DOM beserta layar gelap penutupnya dan mengembalikan fungsi scroll halaman.
- **Bantuan Halaman Shortlink**:
  - Timer hitung mundur tidak dipercepat, karena server shortlink memeriksa lama tunggu dan menolak permintaan yang terlalu cepat.
  - Menjaga status `document.hasFocus() === true` agar hitung mundur tidak berhenti saat Anda berpindah tab.
  - Membuka kunci tombol **Continue / Get Link** (`#btn-main`, `#get-link`, `#wpsafe-link`, dll.) yang dinonaktifkan (`disabled`) dan mengekstrak URL tujuan langsung dari parameter Base64/URL (`?url=`, `?go=`, `?r=`, `?link=`).
