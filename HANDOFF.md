# Handoff: Kejar Klitih

Kondisi per 28 Desember 2026, branch `claude/gallant-bardeen-hz78r8`. Baca ini dulu, lalu `README.md`, lalu `tools/uji/README.md`.

## 1. Ringkasan

Game 3D browser: Mas Jaga, relawan ronda, mengejar rombongan klitih naik motor trail di Jogja malam hari, gaya Road Rash dengan suasana GTA. Main di laptop dan HP. three.js 0.180 lewat CDN, modul ES, tanpa build. Model dibuat dengan Blender (paket Python `bpy`).

Yang tayang sama persis dengan isi branch ini, ditambah `assets/moto/` yang sengaja tidak ada di git.

## 2. Mulai kerja

1. Ambil branch `claude/gallant-bardeen-hz78r8` dan bekerja di situ.
2. `cd tools/uji && npm install`, lalu `node bot4.js 1` untuk memastikan game jalan.
3. Tanpa `assets/moto/`, game otomatis memakai KLX buatan sendiri. Itu normal di checkout baru (lihat bagian 6).

Main lokal: `python3 -m http.server 8000`.

## 3. Yang tayang

Dua artifact pribadi di claude.ai milik pemilik repo. Cari dengan `list_artifacts`:

- **Kejar Klitih**: game-nya
- **Karakter game klitih**: viewer 3D, `viewer.html` yang dinaikkan sebagai `index.html`

Cara memperbarui: `get_artifact` untuk versi terbaru, lalu `publish_files` dengan `base_version` itu dan **hanya berkas yang berubah**. Berkas yang tidak disebut tetap ada, termasuk `assets/moto/`.

- **Jangan pakai mode `replace` dan jangan hapus `assets/moto/`**. Motor belian di sana bisa hilang dari game.
- Berkas baru di `src/` harus ikut dinaikkan, kalau lupa game gagal dimuat.
- Berkas `.glb` tidak terkirim ke pengunjung lewat link publik claude.ai. Untuk umum pakai hosting statis.

## 4. Permintaan pemilik yang berlaku terus

- Bahasa Indonesia santai, jawaban ringkas, langsung kerjakan.
- **Mengejar pakai motor di jalanan**, bukan lari. Menangkap dengan memukul dan menendang seperti Road Rash.
- **Gas harus ditekan**, tidak otomatis. Kecepatan jangan terlalu tinggi. Kontrol harus halus.
- **Malam yang gelap**, kota realistis dan detail, gaya film: bayangan kebiruan, lampu hangat, bloom hanya dari yang menyala.
- **Peta bergaya GTA, tapi bentuk dan nama jalannya mengikuti Jogja asli.** Jangan terlalu rumit.
- Semua motor pakai model MotoCross belian, dengan kombinasi warna berbeda-beda. Mas Jaga tetap corak grafiti asli.
- Gas pol cuma mengangkat **ban depan**, motornya tidak melompat.
- Klitih datang lebih dari satu motor. Orang yang ternyata bukan klitih harus jarang.
- Kentongan sudah dihapus, jangan dikembalikan.
- Ada jeda sebelum malam berakhir, dan layar persiapan sebelum tiap malam.
- Lewat malam ke-3 pemain bisa mengajak tetangga ikut mengejar.
- Kata "bajaj" dalam permintaan berarti motor.

Batas isi: tidak sadis, klitih bertutup muka, tanpa atribut sekolah atau geng asli, tanpa logo merek asli. Mereka jatuh lalu menyerah ke warga.

## 5. Cara kerja game

| Berkas | Isi |
|---|---|
| `src/game.js` | Aturan main, kendali motor (`drive`), kamera, HUD, klitih (`Gang`, `Pack`), panggilan (`call`), akhir malam (`finish`, `curtain`, `end`), persiapan (`prep`) |
| `src/fight.js` | Pukul, tendang, rebut gir, senjata |
| `src/kawan.js` | Tetangga yang ikut, membuntuti jejak pemain |
| `src/career.js` | Uang, upgrade, bekal, jenis klitih, warna motor, simpanan (`localStorage`, kunci `kejar-klitih-save`) |
| `src/physics.js` | Tabrakan kotak miring |
| `src/plan.js` | Jalan, gang, blok, nama tempat di kisi lurus |
| `src/peta.js`, `src/warp.js` | Letak asli tiap persimpangan, dan pelengkungan kota ke sana |
| `src/city.js`, `src/kit.js` | Mengisi kota, streaming, potongan ruko dan kabel |
| `src/life.js`, `src/ambience.js` | Pejalan kaki dan penyeberang; gerimis, kabut, daun, bekas ban |
| `src/rigs.js`, `src/materials.js`, `src/surfaces.js` | Pengendara, motor, lalu lintas; bahan; tekstur dari kode |
| `src/film.js` | Urutan gambar akhir: AO, sorot cahaya, bloom, warna |
| `src/signs.js`, `src/posters.js`, `src/ui.js`, `src/audio.js` | Papan nama, poster, HUD dan input dan peta, suara |

**Hal terpenting: ada dua ruang.** Semua logika (posisi, jalan, tabrakan, AI) memakai kisi lurus di `plan.js`. Yang terlihat dilengkungkan di GPU oleh `W(x, z)` ke letak aslinya, dan pandangan diluruskan lagi di posisi kamera supaya benda dekat tidak melar. Akibatnya:

- Tambah jalan atau tabrakan: kerjakan di kisi lurus.
- Benda yang digambar dengan bahan biasa otomatis ikut melengkung. Shader buatan sendiri yang tidak lewat `project_vertex` harus memanggil `bend()`.
- Menaruh sesuatu di layar dari posisi dunia (tanda target, sorot lampu) harus lewat `bend()` dari `warp.js`.
- Peta menggambar lewat `W()` langsung.
- Mengubah persimpangan: ubah `plan.js` dan `tools/peta/nodes.py`, lalu ikuti `tools/peta/README.md`.

Sudut `yaw`: arah maju = (sin, cos), sumbu lokal +X = kiri.

Angka penting: satu malam 390 detik (23.00 sampai 04.00); target `min(9, 2 + malam)` motor; jatah jatuh 4, tambah 1 dengan jamu; bos tiap malam kelipatan 3; tetangga mulai malam ke-4 (2 orang, 3 orang mulai malam ke-7). Uang di kode dikali 100 saat ditampilkan.

Mutu gambar: `LV` 0, 1, 2 di `game.js`. HP mulai dari 1 (tanpa bayangan lampu dan AO), resolusi dijaga minimal 1,35×.

## 6. Yang tidak ada di GitHub

Repo ini **publik**.

| Apa | Kenapa | Cara mendapatkannya |
|---|---|---|
| `assets/moto/` | Model belian, lisensinya melarang membagikan berkasnya | Minta pemilik mengunggah lagi `.blend` MotoCross (Blendkit, 2K), lalu `MHDATA=... python blender/motocross.py berkas.blend` |
| Data MakeHuman (`MHDATA`) | 38 MB, CC0 | Clone `github.com/makehumancommunity/makehuman`, lalu `tools/siapkan-makehuman.sh <clone> <tujuan>` |
| `tools/peta/jogja.json` | Data mentah jalan | `tools/peta/README.md` |

Tiga tekstur motor (`.webp`) bisa dibaca balik dari artifact, tapi `moto.glb` 4,6 MB melebihi batas baca alatnya (4 MB). Jadi berkas `.blend` tetap diperlukan kalau motornya mau diubah.

Sebelum setiap commit, pastikan hasilnya 0:

```bash
git diff --cached --name-only | grep -c assets/moto
```

## 7. Membangun ulang model

Python 3.13 dengan `pip install bpy numpy pillow`.

- Orang dan KLX cadangan: `MHDATA=... OUTTMP=/folder/sementara python blender/export_real.py mas_jaga`
- Kota: `cd blender && python export_city.py` (beberapa menit)
- Isi toko: `python blender/makeshop.py 0` sampai `3`, lalu `python blender/makeshop.py join`
- Motor: `python blender/motocross.py berkas.blend`

## 8. Kondisi terakhir

Baru selesai: susunan jalan dari data OpenStreetMap (97 jalan utama, 39 gang, semua tersambung), peta gaya GTA dengan garis rute ungu, kontrol lebih halus.

Hasil tes pada versi ini:

- Kontrol di 14 m/s: putaran maksimal 58 derajat/detik (dulu 91), hentakan belok 3,3 rad/s² (dulu 7,1). Berhenti dari 50 km/jam dalam 1,15 detik.
- Simpanan, belanja, persiapan, tampilan HP, akhir malam (menang, jatuh, waktu habis), dan viewer: lolos. Tidak ada piksel rusak di 40 sudut pandang (`nan.js`).
- Tidak ada orang duduk tanpa kendaraan, tidak ada posisi yang rusak (NaN), pemain tidak menembus kendaraan.
- Bot, 7 malam percobaan dengan target 3 sampai 5: menangkap 1, 0, 1, 3, 3, 0, 2 motor. Dua kali nol. Sebelum susunan jalan baru, dua malam yang tercatat memberi 4 dan 3. Datanya terlalu sedikit untuk memastikan peta barunya lebih sulit, tapi patut dicurigai.

Belum pernah diuji: **HP dan kartu grafis asli.** Semua tes memakai render CPU, jadi kelancaran, enak tidaknya kontrol, dan posisi tombol di jempol hanya diketahui dari pemilik.

## 9. Masalah yang diketahui

- Letak jalan dihaluskan, tidak persis: setengah titik ukur meleset di bawah 42 m, 10% terburuk lebih dari 78 m, paling jauh 154 m. Bundaran, jalan searah, dan pertigaan rumit disederhanakan.
- Kali Code digambar di posisi kisi, belum dari data aslinya.
- Kalau waktu habis, judul rekap tertulis "Ronda selesai lebih cepat", padahal sudah jam 04.00. Ada di `end()` dalam `src/game.js`.
- Klitih yang jauh dan tetangga yang terjepit kadang bertumpuk sesaat dengan kendaraan lain.
- Andong sesekali menyerempet becak.
- Kaki sopir becak belum mengayuh.
- `docs/game-hp.png` masih gambar versi lama.

## 10. Lanjutan yang disarankan

1. Minta pemilik mencoba di HP: lancar atau patah-patah, kontrol sudah halus belum, kotak hitam yang dulu masih muncul atau tidak (pernah ditanya, belum dijawab).
2. Jalankan bot lebih banyak malam. Kalau memang lebih sulit, turunkan kecepatan klitih di malam awal atau dekatkan titik muncul di `call()` (sekarang 90 sampai 220 m).
3. Indikator target sudah ditawarkan, belum dijawab: "Klitih 1/3", jam merah menjelang 04.00, "Kurang 2 motor lagi". Dulu pemilik sempat bertanya apa tanda malam selesai, jadi ini kemungkinan berguna.
4. Perbaiki hal kecil di bagian 9.

## 11. Jebakan

- Baris kode di `src/` panjang-panjang. Jangan menyisipkan komentar `//` di tengah baris, sisa barisnya ikut mati.
- Saat menambal dengan skrip, pastikan teks yang dicari muncul tepat satu kali.
- Kanal alpha di gambar HDR dipakai sebagai tanda "menyala sendiri" untuk bloom. Bahan baru yang menulis alpha di atas 1 akan ikut bersinar.
- Hitungan shader yang bisa menghasilkan NaN pernah membuat kotak hitam besar di laptop pemilik. Jaga `pow`, `sqrt`, `normalize`, dan pembagian; saringannya ada di `film.js`.
- Kalau perubahannya cuma visual, bandingkan `finger.js` sebelum dan sesudah.

## 12. Aturan git

Push hanya ke `claude/gallant-bardeen-hz78r8`. Jangan buat pull request kecuali diminta. Jangan menaruh data pribadi, nama model AI, atau berkas belian di repo.
