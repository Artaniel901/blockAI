# blockAI Lite

[English](README.md) · **Bahasa Indonesia** · [한국어](README.ko.md) · [日本語](README.ja.md) · [简体中文](README.zh-CN.md) · [Español](README.es.md)

Ekstensi Chrome (Manifest V3) yang memblokir iklan dan tracker, membatasi popup, dan memperingatkan sebelum Anda membuka link atau situs berbahaya. Semua pemeriksaan berjalan di komputer Anda sendiri, tanpa telemetri.

Versi sekarang: 0.16.2. Beranda dan halaman cek tersedia dalam 16 bahasa. Tampilan detail dan halaman pengaturan masih berbahasa Indonesia.

Versi Android: [blockAI for Android](https://github.com/Artaniel901/blockAI-android).

## Tangkapan layar

| Panel beranda | Cek link |
|---|---|
| <img src="docs/screenshots/popup-home.png" width="300" alt="Panel beranda blockAI dengan tombol YouTube, Buka internet, dan Cek file atau link"> | <img src="docs/screenshots/check-link.png" width="480" alt="Halaman cek link yang menampilkan hasil berbahaya untuk evil.example"> |

| Peringatan sebelum halaman berisiko | Halaman yang dihentikan |
|---|---|
| <img src="docs/screenshots/link-guard-warning.png" width="420" alt="Peringatan Link Guard di atas halaman yang meniru login bank"> | <img src="docs/screenshots/blocked-page.png" width="420" alt="Halaman dihentikan karena alamatnya ada di daftar ancaman"> |

Pengaturan, ringkasan perlindungan:

<img src="docs/screenshots/settings.png" width="860" alt="Halaman pengaturan dengan ringkasan perlindungan dan kejadian terbaru">

Tangkapan layar berasal dari profil Chrome uji di server uji lokal. Nama situs di dalamnya (evil.example, bca-login-verify.example) adalah rekaan.

## Fitur

### Iklan, tracker, dan elemen
- Memblokir request iklan dan tracker dengan aturan jaringan Chrome (declarativeNetRequest). Daftarnya dibuat dari EasyList, EasyPrivacy, ABPindo (Indonesia), List-KR, dan YousList (Korea).
- Menyembunyikan elemen iklan, termasuk aturan khusus untuk 2.619 situs. Banner cookie juga bisa disembunyikan kalau Anda menyalakannya.
- Pemilih elemen: klik bagian halaman yang ingin disembunyikan, dan aturannya disimpan untuk situs itu.
- Menangani skrip pendeteksi adblock di situs biasa, dan membantu halaman shortlink tanpa mempercepat hitung mundurnya.

### Popup
- Dua mode, Seimbang dan Ketat. Seimbang tetap mengizinkan jendela yang Anda buka sendiri dengan klik. Ketat membatasi semua jendela baru, termasuk jendela login.

### Link dan situs berbahaya
- Link Guard memeriksa pola alamat yang mencurigakan: domain peniru merek Indonesia dan Korea (BCA, BRI, DANA, Tokopedia, Naver, Toss, dan lainnya), huruf Cyrillic atau Yunani yang mirip huruf Latin, serta file program dari tempat unggahan bebas.
- Model ML lokal (regresi logistik yang dilatih dari dataset PhiUSIIL) menilai nama domain. Model ini belajar dari pilihan Anda sendiri, misalnya "Situs ini aman" atau "Laporkan phishing".
- Daftar domain phishing dan malware publik diperbarui otomatis setiap 12 jam. Halaman yang ada di daftar itu dihentikan sebelum terbuka.

### Beranda dan pemeriksaan
- Beranda di panel punya tiga tombol besar: YouTube, Buka internet, dan Cek file atau link.
- Cek file atau link: tempel sebuah link, lalu hasilnya muncul sebagai Aman, Perlu dicek, atau Berbahaya, disertai alasannya. Link itu tidak dibuka dan tidak dikirim ke mana pun.
- Setiap unduhan diperiksa dari nama file, jenis file, penilaian Chrome, dan situs asalnya. blockAI tidak pernah membuka atau menjalankan file yang diunduh.

### Pengaturan per situs
- Profil situs: Iklan, Tracker, Elemen iklan, Popup, Banner cookie, Link Guard, dan ML phishing bisa diatur terpisah untuk setiap situs dan subdomainnya.
- Jeda di satu situs, atau jeda semua situs.
- Bank, dompet digital, gateway pembayaran, dan situs pemerintah tidak pernah difilter oleh daftar iklan, supaya tetap berfungsi.

### Data Anda
- Riwayat lokal harian dan 7 hari: elemen yang disembunyikan, popup yang dicegah, peringatan, dan halaman yang dihentikan. Yang dicatat hanya nama domain. Riwayat disimpan 30 hari, pencatatan bisa dimatikan, dan riwayat bisa dihapus.
- Cadangan lengkap dan pemulihan di Pengaturan, bagian Data & cadangan. Pemulihan bisa dibatalkan.

### blockAI Companion (opsional)
Kalau aplikasi Windows blockAI Companion terpasang, beranda menampilkan skor keamanan komputer dan hasil pemeriksaan programnya. File yang selesai diunduh juga bisa diperiksa oleh Companion. Hubungannya lewat Native Messaging dan hanya terjadi di komputer itu. Companion tidak ada di repo ini, dan tanpa Companion ekstensi tetap berfungsi penuh.

## YouTube

YouTube memeriksa iklannya sendiri. Kalau iklan atau pengukuran iklannya diblokir, dibuang dari data video, disembunyikan, atau dilewati otomatis, akun YouTube gratis bisa mendapat peringatan bahwa pemblokir iklan tidak diizinkan, dan videonya bisa macet.

Karena itu, secara bawaan blockAI tidak memfilter iklan dan tracker di YouTube (youtube.com, youtube-nocookie.com, youtubekids.com, video YouTube yang ditempel di situs lain, dan frame di dalam YouTube). Pengaturan global dan mode otomatis tidak mengubah hal ini. Cek link, penghenti situs berbahaya, kendali popup, banner cookie, dan aturan elemen buatan Anda tetap berlaku di YouTube.

Untuk memblokir iklan YouTube, buka youtube.com, klik ikon blockAI, buka Atur situs ini, nyalakan Iklan (dan Tracker kalau mau), tekan Simpan, lalu refresh halaman. Setelah itu YouTube bisa menampilkan peringatan pemblokir iklan. blockAI tidak pernah menyembunyikan peringatan itu, supaya Anda tetap tahu keadaan sebenarnya. Untuk kembali ke bawaan, matikan lagi kedua tombol itu dan simpan.

## Privasi

- Tidak ada telemetri dan tidak ada akun. Pengaturan, riwayat, dan data belajar ML tersimpan di penyimpanan Chrome di komputer Anda.
- Ekstensi hanya mengunduh dua daftar ancaman dari `malware-filter.gitlab.io`, setiap 12 jam. Riwayat browsing tidak dikirim. Unduhan ini bisa dimatikan di Pengaturan lewat "Daftar ancaman otomatis".
- Ekstensi tidak membaca atau mengubah koneksi HTTPS, dan tidak memasang sertifikat.

## Memasang

blockAI Lite belum ada di Chrome Web Store. Cara memasangnya:

1. Unduh repo ini (tombol Code, lalu Download ZIP) dan ekstrak. Simpan foldernya di tempat yang tidak akan dihapus.
2. Buka `chrome://extensions` di Chrome.
3. Nyalakan Developer mode di kanan atas.
4. Klik Load unpacked, lalu pilih folder yang berisi `manifest.json`.
5. Sematkan ikon blockAI lewat ikon puzzle di bilah alat.

Chrome menjalankan ekstensi langsung dari folder itu. Jangan memindah atau mengganti nama foldernya. ID ekstensi dihitung dari alamat folder, jadi folder baru berarti ekstensi baru, dan pengaturan serta data belajar ML yang lama tidak ikut pindah.

Untuk memperbarui, timpa isi folder dengan versi baru, lalu klik Reload pada blockAI Lite di `chrome://extensions`. Daftar perubahan setiap versi ada di [INSTALL.md](INSTALL.md) (berbahasa Indonesia).

Versi minimum Chrome adalah 121. Browser lain berbasis Chromium belum diuji.

## Izin yang dipakai

| Izin | Untuk apa |
|---|---|
| `storage` | Menyimpan pengaturan, profil situs, riwayat lokal, dan data belajar ML |
| `alarms` | Memperbarui daftar ancaman setiap 12 jam |
| `declarativeNetRequest` | Memblokir request iklan, tracker, dan situs berbahaya |
| `activeTab`, `tabs` | Mengetahui situs di tab yang sedang dibuka, untuk panel dan profil situs |
| `nativeMessaging` | Berbicara dengan blockAI Companion, kalau terpasang |
| `downloads` | Membaca daftar unduhan untuk memeriksa file yang berisiko |
| `scripting` | Memasang skrip YouTube hanya di domain YouTube yang Iklannya Anda nyalakan |
| `http://*/*`, `https://*/*` | Menjalankan filter dan Link Guard di semua situs |

## Struktur folder

| Lokasi | Isi |
|---|---|
| `manifest.json` | Deklarasi ekstensi dan nomor versi |
| `background.js` | Service worker: pengaturan, aturan jaringan, daftar ancaman, unduhan |
| `core.js` | Logika kebijakan bersama: profil situs, aturan YouTube, aturan dinamis |
| `content.js`, `anti-adblock.js`, `popup-guard.js`, `site-ads.js`, `player-ads.js` | Skrip yang berjalan di halaman |
| `youtube-network.js` | Pembuang data iklan YouTube, dipasang hanya kalau Anda menyalakannya |
| `phishing-ml.js`, `phishing-ml-page.js` | Model ML lokal |
| `pages/` | Panel, pengaturan, halaman blokir, dan halaman cek |
| `rules/`, `data/` | Daftar filter yang sudah dikonversi, data awal, terjemahan |
| `ml/` | Skrip pembuat dataset dan pelatihan model |
| `docs/screenshots/` | Gambar-gambar di README ini |
| `tools/` | Alat build dan pemeriksaan |
| `tests/` | Tes otomatis |

## Pengembangan

Tidak ada dependensi npm. Yang dibutuhkan hanya Node.js 22 atau yang lebih baru (diuji dengan Node.js 24).

Jalankan semua tes dari folder repo:

```bash
node --test "tests/*.test.js"
```

Buat ulang daftar filter. Perintah ini mengunduh daftar terbaru ke folder cache yang Anda pilih:

```bash
node tools/build-filters.cjs <cache-folder> --download
```

Alat lain:
- `node tools/contrast.cjs` memeriksa kontras warna teks tampilan.
- `node tools/ui-shots.cjs <extension-folder> <output-folder>` merender halaman ekstensi di Chrome uji tanpa tampilan (headless) dan menyimpan tangkapan layarnya. Setiap nama host diarahkan ke server uji lokal.
- `tools/build-i18n.cjs` membuat `data/i18n.js` dari `tools/i18n-own.cjs` dan teks aplikasi Android blockAI. Alat ini butuh folder `res` dari proyek Android itu.
- `ml/` berisi pembuat dataset dan pelatihan model. Penjelasannya ada di [ml/README.md](ml/README.md).

## Batasan

- Daftar iklan bawaan hanya berubah ketika ekstensi dibuat ulang. Daftar ancaman diperbarui sendiri, tapi daftar iklan tidak.
- Ekstensi hanya bekerja di Chrome. Iklan di dalam aplikasi lain tidak terjangkau.
- "Aman" artinya pemeriksaan tidak menemukan apa-apa. Itu bukan jaminan bahwa situs atau file pasti aman.
- Tes otomatis memakai halaman uji dan API tiruan. Perilaku YouTube untuk akun gratis yang login belum diuji langsung.

## Lisensi

Kode blockAI memakai lisensi MIT, lihat [LICENSE](LICENSE).

Data filter yang ikut dibundel (`rules/ads.json`, `rules/trackers.json`, `data/filters.js`) dikonversi dari daftar pihak ketiga dan tetap memakai lisensi aslinya: EasyList, EasyPrivacy, dan ABPindo (GPL-3.0 atau CC BY-SA 3.0), List-KR (GPL-3.0), dan YousList (CC BY 4.0). Model ML dilatih dari dataset PhiUSIIL (Prasad dan Chandra, 2024, CC BY 4.0). Rinciannya ada di [THIRD-PARTY-NOTICES.md](THIRD-PARTY-NOTICES.md).
