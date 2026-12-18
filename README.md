# Photo Booth — PD IAI Jawa Tengah 2026

Aplikasi web **Photo Booth 100% lokal (offline-ready)** berbasis HTML, CSS, dan JavaScript murni menggunakan template resmi **KONFERDA, SEMINAR, BAKSOS & PLAYON BARENG APOTEKER — PD IAI Jawa Tengah Tahun 2026** (`template.jpeg`).

## Fitur Utama
- **Full Lokal & Offline (PWA)**: Mendukung instalasi ke Home Screen (Android / iOS / Desktop) dan berjalan penuh tanpa koneksi internet berkat Service Worker (`sw.js`).
- **Sesi 3 Pose Fleksibel**: Pilihan timer **0d** (manual trigger per jepretan), **3d** (default), atau **5d** dengan efek visual *flash*, suara *beep* countdown, dan suara *shutter* kamera (Web Audio API).
- **Flip Kamera (Depan / Belakang 1×)**: Mendukung pergantian kamera depan (*mirror*) dan kamera belakang utama 1× (menghindari lensa 0.5× / *ultra-wide*).
- **Revisi per Foto**: Bisa mengulang satu pose tertentu (`Foto 1`, `Foto 2`, atau `Foto 3`) tanpa menghapus dua foto lainnya.
- **Download PNG HD & Share Foto**: Hasil strip beresolusi tinggi (`1600 × 3200 px`) siap diunduh atau langsung dibagikan via Web Share API di HP.
- **Halaman Cetak Operator (`/print.html`)**: Halaman terpisah untuk menata beberapa hasil PNG photo strip ke lembar **A4 Portrait (`210 × 297 mm`)** dengan preset grid, pengaturan margin/jarak, garis bantu potong (*cut marks*), dan cetak multi-halaman.

## Cara Menjalankan

> **Catatan:** Jangan buka `index.html` langsung lewat `file://` karena browser membatasi izin kamera dan ekspor canvas. Gunakan server lokal berikut:

### Cara Cepat (macOS)
Double-click file **`start.command`** di folder ini. Terminal akan menjalankan server lokal dan otomatis membuka `http://localhost:8080` di browser.

### Cara Manual (macOS / Linux / Windows)
Jalankan perintah berikut di folder proyek:

```bash
python3 -m http.server 8080
```

Lalu buka browser (Chrome / Safari / Edge) dan kunjungi:
**`http://localhost:8080`**

## Halaman Cetak Operator (`/print.html`)
Buka **`http://localhost:8080/print.html`** (terpisah dari tampilan peserta) untuk menata beberapa file PNG hasil photo booth ke kertas **A4 Portrait**:
1. Tarik (*drag-and-drop*) atau pilih beberapa file PNG photo strip.
2. Pilih preset tata letak (**4 Strip 2×2**, **6 Strip 3×2**, **Tinggi 15 cm**, atau **8 Strip 4×2**), atur jarak/margin (**Rapat / Sedang / Lega**), dan aktifkan/nonaktifkan **Garis Bantu Potong**.
3. Klik **Cetak Lembar A4** (`Cmd+P` / `Ctrl+P`) dengan pengaturan: **Paper: A4**, **Orientation: Portrait**, **Margins: None**, **Scale: 100%**.

## Struktur File
- `index.html`, `styles.css`, `app.js` — Aplikasi utama Photo Booth peserta
- `print.html`, `print.css`, `print.js` — Halaman cetak lembar (A4 / F4 / Legal, Portrait & Landscape) khusus operator
- `manifest.webmanifest`, `sw.js`, `icons/` — Konfigurasi PWA & cache offline
- `template.jpeg` — Template resmi 3 slot foto (`800 × 1600 px`)
- `start.command` — Skrip sekali-klik untuk menjalankan server lokal di macOS
