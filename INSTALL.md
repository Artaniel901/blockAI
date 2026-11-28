# blockAI Lite 0.16.2

Seluruh file yang dibutuhkan untuk menjalankan **blockAI Lite** berada di dalam folder `blockAI-lite`.

## Cara Memperbarui di Chrome
1. Buka `chrome://extensions/` di profil Chrome yang memakai blockAI.
2. Klik **Reload (↻)** pada kartu **blockAI Lite**, lalu **Refresh (F5)** halaman yang sedang dibuka.

Pengaturan dan daftar "Situs ini aman" tetap tersimpan selama folder ekstensinya sama. Kalau memuat folder lain lewat **Load unpacked**, Chrome menganggapnya ekstensi baru dan data itu tidak ikut pindah.

## Yang Baru di 0.16.2
- **Tombol Iklan dan Tracker di profil YouTube bisa diatur lagi.** Kalau belum ada profil YouTube (tulisan "Mengikuti global"), iklan YouTube tetap dibiarkan seperti di 0.16.1.
- Kalau **Iklan** dinyalakan lalu disimpan untuk youtube.com, iklan YouTube diblokir: data iklan di player dibuang dan request iklan diblokir. **Tracker** memblokir request pengukuran. Keduanya bisa dinyalakan terpisah.
- Akibatnya YouTube bisa menampilkan peringatan pemblokir iklan ke akun gratis. Peringatan itu tidak disembunyikan blockAI.
- Profil youtube.com hanya berlaku untuk youtube.com dan subdomainnya, termasuk video youtube.com yang ditempel di situs lain. youtube-nocookie.com dan youtubekids.com mengikuti profilnya sendiri.
- Ekstensi kini meminta izin `scripting`, dipakai untuk menjalankan skrip YouTube hanya di situs YouTube yang Iklannya Anda nyalakan.

Sesudah memperbarui, klik **Reload (↻)** pada blockAI Lite, lalu refresh tab YouTube yang sedang terbuka.

## Yang Baru di 0.16.1
- **YouTube bisa diputar lagi tanpa peringatan pemblokir iklan.** YouTube memeriksa iklannya sendiri. Kalau iklan atau pengukuran iklannya diblokir, diubah, disembunyikan, atau dilewati otomatis, akun YouTube gratis bisa mendapat peringatan bahwa pemblokir iklan tidak diizinkan, dan videonya bisa macet. Mulai versi ini blockAI tidak lagi mengganggu iklan YouTube. Pemutar YouTube sendiri yang menayangkan iklan, menampilkan tombol **Lewati**, lalu lanjut ke video. Ini berlaku di youtube.com, youtube-nocookie.com, youtubekids.com, dan video YouTube yang ditempel di situs lain.
- Yang tetap bekerja di YouTube: cek link, blokir situs berbahaya, kendali popup, penyembunyi banner cookie (kalau dinyalakan), dan aturan elemen yang Anda buat sendiri.
- Di profil situs YouTube, tombol **Iklan** dan **Tracker** dikunci mati karena tidak berlaku di sana. Profil YouTube lama yang menyalakan keduanya juga tidak lagi memblokir iklan YouTube.
- Tombol YouTube di beranda sekarang bertuliskan "Tonton video".
- Situs lain tetap difilter seperti sebelumnya.

Sesudah memperbarui, klik **Reload (↻)** pada blockAI Lite, lalu refresh tab YouTube yang sedang terbuka.

## Yang Baru di 0.16.0
Tampilan dan cara kerjanya dibuat mirip aplikasi blockAI di Android, sejauh yang bisa dilakukan sebuah ekstensi Chrome.
- **Beranda baru di panel.** Satu kolom dengan tiga tombol besar: **YouTube** (membuka youtube.com di tab baru), **Buka internet** (membuka Google di tab baru), dan **Cek file atau link**. Di atasnya ada status dalam kata-kata ("Perlindungan menyala"), lalu kartu **Keamanan komputer** dan **Penjaga aplikasi**. Tulisan dan tombol dibuat besar. Semua fitur lama (jeda per situs, pilih elemen, penghitung, pengaturan) tetap ada di balik tombol **Lihat detail**.
- **Halaman Cek file atau link** (tombol ketiga di beranda). Tempel sebuah link, hasilnya **Aman**, **Perlu dicek**, atau **Berbahaya** disertai alasan dalam bahasa sehari-hari. Pemeriksaan memakai aturan Link Guard, model ML lokal, dan daftar ancaman yang sudah ada. Link tidak dibuka dan tidak dikirim ke mana pun.
- **Pemeriksaan unduhan.** Ekstensi kini melihat setiap file yang diunduh dan menandai yang berisiko: program dan skrip, file kompres, dokumen makro, nama dengan dua akhiran seperti `.pdf.exe`, penilaian bahaya dari Chrome sendiri, dan file dari situs yang ada di daftar ancaman. blockAI **tidak pernah membuka, menjalankan, atau menampilkan** file yang diunduh. Daftar unduhan hanya disimpan selama Chrome terbuka (maksimal 20).
- **16 bahasa**, sama dengan aplikasi Android: English, Indonesia, Melayu, Filipino, Vietnam, Thai, Mandarin, Kanton, Hokkien, Jepang, Korea, Rusia, Jerman, Spanyol, Portugis (Brasil dan Portugal). Pilih lewat kotak bahasa di bagian bawah panel. **Pemasangan yang sudah ada tetap berbahasa Indonesia**, pemasangan baru dimulai dengan English. Beranda dan halaman cek diterjemahkan penuh; tampilan detail dan halaman pengaturan masih berbahasa Indonesia.
- **Terhubung ke blockAI Companion (opsional).** Jika Companion terpasang, kartu Keamanan menampilkan skor perangkat, kartu Penjaga aplikasi menampilkan jumlah program berbahaya yang ditemukan, dan file yang selesai diunduh bisa diperiksa oleh Companion. Tanpa Companion semuanya tetap berfungsi, dan kartu hanya menampilkan petunjuk untuk memasangnya. Companion versi lama akan memberi pesan agar diperbarui. Protokolnya tetap schema v1 dan hanya menambah dua pesan (`security_req`/`security_state` dan `inspect_file`/`inspect_result`).
- **Izin baru: `downloads`** (hanya untuk membaca daftar unduhan). Chrome mungkin meminta Anda menyetujui izin ini setelah Reload.
- Perbaikan: file `rules/ads.json`, `rules/trackers.json`, dan `data/filters.js` hilang dari folder kerja (ada di riwayat Git) sehingga ekstensi gagal dimuat. File itu sudah dikembalikan apa adanya dari commit terakhir.
- Pengaturan, statistik, profil, dan pembelajaran ML yang sudah ada tidak diubah. Hanya satu kunci baru, `uiLang`, ditambahkan.

### Cara memperbarui
1. Buka `chrome://extensions/` di profil Chrome yang memakai blockAI.
2. Klik **Reload (↻)** pada kartu **blockAI Lite**. Jangan memilih folder lain lewat **Load unpacked**, karena ID ekstensi (dan seluruh data Anda) terikat ke folder ini.
3. Jika Chrome menampilkan **Errors**, klik tombol itu dan kirimkan tulisannya. Jika muncul permintaan izin **downloads**, setujui.
4. Klik ikon blockAI di bilah alat untuk melihat beranda baru.

## Yang Baru di 0.14.0
- Tampilan baru untuk panel, pengaturan, dan halaman blokir, dengan design system bersama (`pages/tokens.css`, `pages/ui.css`, `pages/icons.svg`).
- Panel menampilkan lapisan perlindungan yang aktif di situs ini (Jaringan, Elemen, Popup, Tautan, ML) dan bagian **Mengapa status ini?** yang berisi bukti dari mesin deteksi. “Jeda di situs ini” dan “Jeda semua situs” kini dipisah. Jeda semua situs memerlukan dua klik.
- Riwayat lokal harian dan 7 hari: elemen disembunyikan, popup dicegah, peringatan, navigasi dihentikan, dan halaman berisiko, dengan definisi setiap angka. Riwayat disimpan 30 hari dan maksimal 100 peristiwa. Hanya nama domain yang dicatat. Pencatatan bisa dimatikan dan riwayat bisa dihapus.
- Peringatan yang muncul lagi setelah pengaturan diubah tidak dihitung dua kali.
- Cadangan lengkap dan pemulihan yang diverifikasi, bisa diulang, dan bisa dibatalkan (lihat `docs/MIGRATION.md`).
- Nomor versi hanya diambil dari `manifest.json`. Panel sebelumnya masih menulis v0.11.1.
- Domain panjang dipotong di tengah agar nama domain utama tetap terlihat.
- Alat: `tools/check-extension-id.ps1` (cek ID dan folder, hanya membaca), `tools/ui-shots.cjs` (tangkapan layar di Chrome uji), `tools/contrast.cjs` (kontras token).

## Yang Baru di 0.13.1
- Keamanan: halaman web tidak lagi bisa membaca daftar ancaman, daftar domain popup, atau bobot model ML lewat event `blockAI:policy`; pencarian daftar dilakukan di dunia terisolasi ekstensi.
- Keamanan: tujuan tombol shortlink yang diambil dari alamat halaman (`?url=...`) kini diberi label host tujuan dan meminta konfirmasi sebelum diikuti.

## Yang Baru di 0.13.0
- Daftar blokir jauh lebih besar: 18.789 aturan jaringan dan 94.306 domain dari EasyList, EasyPrivacy, ABPindo (Indonesia), serta List-KR dan YousList (Korea), ditambah aturan penyembunyian iklan untuk 2.619 situs. Daftar ini ikut terpasang di ekstensi, jadi pembaruannya perlu build ulang (`tools/build-filters.cjs`).
- Bank, dompet digital, gateway pembayaran, dan situs pemerintah tidak pernah difilter oleh daftar tersebut.
- Daftar ancaman otomatis: daftar domain phishing dan malware publik diunduh setiap 12 jam. Hanya daftar itu yang diunduh; riwayat browsing tidak dikirim ke mana pun. Fitur ini bisa dimatikan di pengaturan lewat "Daftar ancaman otomatis".
- Merek Korea ditambahkan: Naver, Kakao, Toss, KB, Shinhan, Woori, Hana, NH, dan Coupang.
- Model ML dilatih ulang dengan data lebih luas, ditambah aturan nama domain peniru merek.
- Regex deteksi adblock diperbaiki, dan sisa kode lisensi serta desktop yang tidak terpakai dihapus.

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
