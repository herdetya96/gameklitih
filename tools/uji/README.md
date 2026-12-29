# Tes otomatis

Menjalankan game sungguhan di Chromium lewat Playwright, tanpa kartu grafis (SwiftShader). Gambar dan log keluar ke `hasil/` (tidak ikut git).

```bash
cd tools/uji && npm install
```

`playwright` diambil dari pemasangan global. Kalau belum ada: `npm i -g playwright && npx playwright install chromium`.

Semua skrip dijalankan dari folder ini. Lama tiap skrip 30 sampai 110 detik; jalankan paling banyak 4 sekaligus, karena render-nya memakai CPU.

| Perintah | Yang dicek |
|---|---|
| `node bot4.js 1` | Bot main satu malam penuh tanpa render. Angka = nomor malam. Lihat `caught`, `falls`, `nanAt` (harus `null`), `me` (tembus kendaraan, harus 0) |
| `node bot5.js 4 bowo,tarno` | Sama, dengan tetangga ikut |
| `node feel.js` | Angka kontrol: putaran, hentakan belok, gas, rem |
| `node maps.js` | Peta kecil dan peta besar: `mp0.png`, `mp1.png` |
| `node play.js '[[x,z,yaw,laju]]' p` | Gambar dari kamera main: `p0.png` dan seterusnya |
| `node close2.js '[[x,z,yaw,tinggi,fov]]' n` | Gambar kota dari titik mana pun: `n0.png` |
| `node mshot.js` | Motor dari dekat |
| `node phone.js new` | Tampilan HP tegak |
| `node prepm.js` | Layar persiapan di HP tegak dan mendatar |
| `node career2.js` | Simpanan, belanja, bos, mulai dari awal |
| `node outro.js` | Menang sampai persiapan malam berikutnya, lalu jatuh terakhir. Butuh lebih dari 2 menit; untuk bagian kalah pakai `kalah.js` |
| `node kalah.js jatuh` / `waktu` | Akhir malam karena jatuh atau kehabisan waktu |
| `node mate.js` | Ajak tetangga: kunci sebelum malam ke-4, pilihan, gambar |
| `node orphan.js` | Orang duduk tanpa kendaraan (`orphans` harus 0) |
| `node wheels.js`, `spin.js` | Roda lengkap dan berputar |
| `node cross.js`, `warga.js`, `heads.js`, `duel2.js`, `street.js`, `hump.js` | Penyeberang, warga datang, toleh kepala, adu pukul, lalu lintas, gas pol |
| `node kabur.js 1 12` | Cara klitih mengendarai motor saat dibuntuti 12 m: laju, rebah, macet, putar balik |
| `node beban.js 5` | Banyak rombongan dikejar terus. `galat` harus kosong, `nan` dan `diam5` harus 0 |
| `node giring.js foto` / `angka` | Warga menggiring klitih ke trotoar: gambar, atau lama dan sisa di aspal |
| `node geser.js` | Ban belakang yang bergeser ke samping saat belok, per jenis kendaraan. `geser%` harus kecil |
| `node jatuh.js` | Tabrakan di 11 sampai 47 km/jam: di bawah 30 harus `aman` |
| `node lalin.js 0,-300` | Kelancaran lalu lintas di sekitar satu titik. `macet` harus 0 |
| `node suara.js`, `HP=1 node suara.js` | Kekerasan suara, yang terdengar di speaker HP, dan bangun lagi sesudah pindah aplikasi |
| `node ringan.js` | Tiap jenis benda ditabrak 50 km/jam: berapa yang roboh dan berapa yang menjatuhkan |
| `node bangun.js` / `foto` | Klitih menabrak mobil: jatuh, bangun, kabur lagi, atau keburu ditangkap |
| `node punggung.js` | Foto tiap senjata di punggung Mas Jaga, tegak dan menunduk |
| `node sport.js` | Beli motor sport, simpanan, dan foto semua pose (butuh `assets/moto/sport.glb`) |
| `node hp.js` | Tuas dan tombol HP dengan dua jempol, HP tegak dan mendatar, dan apa ada yang bertumpuk |
| `node jalan.js` | Benda yang berdiri di badan jalan. Becak, andong, tugu, plengkung, dan tepi gang memang ada |
| `node nan.js` | Piksel rusak (NaN) dari shader di 40 sudut pandang, harus `[0, 0]` |
| `node cost.js` | Jumlah segitiga per jenis benda |
| `node view.js` | `viewer.html` |
| `node finger.js nama` | Sidik jari tata kota (penghalang, lampu, orang) ke `hasil/finger_nama.json`. Jalankan sebelum dan sesudah perubahan visual; hasilnya harus sama |
| `python kisi.py n 6` | Gabung `n0..n5.png` jadi satu gambar |

Variabel lingkungan: `PX=128` ukuran tekstur (kecil = cepat, 512 untuk gambar bagus), `HP=1` layar HP (`play.js`, `mate.js`), `LV=0|1|2` tingkat gambar, `NOMOTO=1` pura-pura tanpa `assets/moto`.

Di halaman, `window.__g` membuka isi game (`p` pemain, `gangs`, `kawan`, `traffic`, `city`, `call()`, `finish(true)`, `crash()`, `skip()`, `level`). `__dt` memaksa langkah waktu, `__norender=1` melewati gambar.

Teleport bisa memunculkan lampu tanpa mobil selama satu frame. Itu efek tesnya, bukan bug game.
