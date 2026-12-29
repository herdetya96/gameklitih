# Kejar Klitih

**Main di sini: https://herdetya96.github.io/gameklitih/**

Game kejar-kejaran motor di kota Jogja mini pada malam hari, dimainkan di browser. Kamu jadi Mas Jaga, relawan ronda: terima laporan lewat HT, cek motor yang mencurigakan, lalu kejar dan jatuhkan klitih dari motornya. Setelah jatuh mereka menyerah dan diamankan warga.

![Tangkapan layar game](docs/game.png)

![Tampilan di HP](docs/game-hp.png)

## Uang dan bengkel

Uang dari ronda disimpan di browser dan bisa dibelikan lima suku cadang, masing-masing tiga tingkat: mesin, rem, ban, jaket, sarung tangan. Klitih punya sifat berbeda: Si Ngebut (cepat, gampang jatuh), Si Badak (kuat, susah digeser), Si Nekat (sering menyerang), dan Bos Klitih tiap malam ketiga.

## Berkelahi

| Aksi | Keyboard | HP | Gamepad |
|---|---|---|---|
| Pukul / pentung | J atau Z | Pukul | X |
| Tendang (menggeser motor lawan) | K atau X | Tendang | B |

- Sejajarkan motor sambil menahan gas, kecepatan akan menyesuaikan lawan.
- Tendang ke arah lapak, tiang, atau kendaraan untuk kerusakan besar.
- Pukul saat gir diayun untuk merebutnya. Pos ronda (titik biru di peta) memberi senjata acak: pentungan, tongkat baseball, galah bambu, wajan, atau raket nyamuk.
- Mukul warga biasa: nilai berkurang 200. Mas Jaga jatuh empat kali: ronda selesai.
- Klitih datang berombongan (2 sampai 4 motor). Sebagian kabur, sebagian balik mengeroyok dari sisi yang kosong.
- Kendaraan itu padat: nyenggol pelan bikin melambat, nabrak kencang bikin jatuh. Hal yang sama berlaku untuk klitih.
- Penyeberang menunggu celah di zebra cross. Menabrak warga: nilai berkurang 300.

## Menjalankan

Tanpa build. Jalankan server statis dari folder ini lalu buka alamatnya:

    python3 -m http.server 8000

`index.html` adalah game-nya, `viewer.html` untuk melihat karakter dan motor dari dekat.

| Tombol | Fungsi |
|---|---|
| W A S D / panah | gas, rem, belok |
| Shift | gas pol |
| P, M, Esc | jeda dan peta |

Di HP game selalu mendatar. Jempol kiri memegang tuas: dorong ke depan untuk gas, miringkan untuk belok, tarik untuk rem. Jempol kanan untuk pukul, tendang, gas pol, dan rem. Buka menu peramban lalu "Tambahkan ke layar utama" supaya tampil layar penuh. Gamepad juga didukung.

## Isi

- `src/plan.js` tata kota: jalan, gang, blok, nama tempat (kisi lurus untuk logika game)
- `src/peta.js` letak asli tiap persimpangan Jogja, dibuat oleh `tools/peta`; `src/warp.js` melengkungkan semua yang terlihat ke sana
- `src/lari.js` cara klitih mengendarai motor dan kabur; `src/giring.js` warga menggiring mereka ke trotoar; `src/senjata.js` bentuk senjata
- `src/city.js` mengisi kota, tabrakan, cahaya lampu jalan, dan streaming objek di sekitar kamera
- `src/materials.js` shader permukaan (genteng, bata, jendela, aspal, air) dan langit
- `src/ambience.js` gerimis, kabut lampu, ngengat, daun tertiup angin, bekas ban
- `src/career.js` uang, upgrade bengkel, simpanan, dan jenis klitih
- `src/posters.js` poster dan mural tembok
- `src/physics.js` tabrakan kotak miring antara motor, mobil, dan tembok
- `src/kawan.js` tetangga yang diajak ikut mengejar mulai malam ke-4
- `src/fight.js` perkelahian di atas motor: pukul, tendang, rebut gir, senjata, percikan
- `src/rigs.js` motor trail dan pengendara, lalu lintas; `src/life.js` pejalan kaki, asap, sorot lampu; `src/game.js` aturan main; `src/ui.js` HUD dan input; `src/audio.js` semua suara
- `blender/cityassets3.py` jajanan dan kehidupan jalanan versi detail: angkringan, bakso, sate, martabak, kios, lesehan, ronde, pengamen
- `blender/` sumber semua model (`pip install bpy pillow`, Python 3.13)
  - `makeshop.py` rak toko (sembako, batik, aksesori HP, oleh-oleh) untuk `assets/tex/etalase.jpg`
  - `maketex.py` memodelkan genteng, bata, paving, aspal, dan daun, lalu merendernya jadi tekstur berulang di `assets/tex`
  - `export_city.py` 101 prototipe bangunan, mobil, dan properti ke `assets/city`, dengan bayangan sudut hasil bake Cycles
  - `export_real.py <nama>` orang (dari MakeHuman, lewat `human.py`) dan KLX (`klx.py`) ke `assets/game` dan `assets/people`; butuh `MHDATA`, folder berisi aset MakeHuman

Lisensi aset pihak ketiga ada di [CREDITS.md](CREDITS.md).

## Alur satu malam

Persiapan (bengkel dan bekal) → ronda → target tercapai, motor melambat dan kamera berputar pelan → rekap → persiapan malam berikutnya. Upgrade permanen, bekal habis dalam satu malam. Aturannya di `src/career.js`, penutup malamnya di `finish()` dan `curtain()` dalam `src/game.js`.

## Tampilan

Semua visual malamnya dihitung di browser, tanpa file tekstur untuk permukaan kota:

- `src/surfaces.js`: 12 permukaan dari kode di GPU saat dimuat (bata, plester retak, rolling door berkarat, aspal, cat baret, kain, dan lainnya), masing-masing punya warna, normal, roughness, tinggi, dan peta keausan.
- `src/kit.js`: sekitar 20 bentuk dasar yang dicap ribuan kali jadi ruko, jendela, kanopi, tandon, trotoar, dan kabel. Tinggi, warna, kemiringan, dan umur diambil dari posisi, jadi kotanya selalu sama. Berkas ini tidak menyentuh penghalang atau tata letak.
- `src/film.js`: urutan gambar akhir. Ambient occlusion, cahaya volumetrik di sorot lampu, bloom hanya untuk yang menyala sendiri (ditandai di kanal alpha), color grading, dan bayangan lembut dari dua lampu jalan terdekat.

`blender/maketex.py` adalah pembuat tekstur lama; game sekarang cuma memakai `daun.png` dan `etalase.jpg` dari `assets/tex`.

## Motor

Motor di game memakai model "MotoCross" karya AmirHossein felekori dari Blendkit (lisensi royalty free, dibeli). Lisensinya membolehkan dipakai di dalam game, tapi bukan membagikan berkas modelnya, jadi `assets/moto/` sengaja tidak ada di repo ini. Tanpa folder itu game otomatis memakai KLX buatan sendiri.

Kalau punya berkas `.blend`-nya, buat ulang isinya dengan:

```bash
python blender/motocross.py motocross.blend
```

## Melanjutkan pengembangan

Kondisi terakhir, keputusan yang sudah diambil, dan jebakannya ada di [HANDOFF.md](HANDOFF.md). Tes otomatis ada di [tools/uji](tools/uji/README.md).
