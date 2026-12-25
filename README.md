# Kejar Klitih

Game kejar-kejaran motor di kota Jogja mini pada malam hari, dimainkan di browser. Kamu jadi Mas Jaga, relawan ronda: terima laporan lewat HT, cek motor yang mencurigakan, lalu pepet dan sorot klitih sampai berhenti.

![Adegan kejar-kejaran](docs/chase.png)

![Tangkapan layar game](docs/game.png)

## Menjalankan

Tanpa build. Jalankan server statis dari folder ini lalu buka alamatnya:

    python3 -m http.server 8000

`index.html` adalah game-nya, `viewer.html` untuk melihat karakter dan motor dari dekat.

| Tombol | Fungsi |
|---|---|
| W A S D / panah | gas, rem, belok |
| Shift | gas pol |
| E | kentongan, klitih di sekitar melambat |
| P, M, Esc | jeda dan peta |

Di HP muncul tombol sentuh: tahan Gas untuk jalan, lepas untuk pelan. Gamepad juga didukung.

## Isi

- `src/plan.js` tata kota: jalan, gang, blok, nama tempat
- `src/city.js` mengisi kota, tabrakan, cahaya lampu jalan, dan streaming objek di sekitar kamera
- `src/materials.js` shader permukaan (genteng, bata, jendela, aspal, air) dan langit
- `src/rigs.js` motor dan pengendara, lalu lintas; `src/game.js` aturan main; `src/ui.js` HUD dan input; `src/audio.js` semua suara
- `blender/` sumber semua model (`pip install bpy`, Python 3.13)
  - `export.py` model detail ke `assets/characters` dan `assets/bikes`
  - `export_game.py` versi ringan untuk game ke `assets/game`
  - `export_city.py` 109 prototipe bangunan dan properti ke `assets/city`
  - `render.py chase x keluar.png 900 24` merender adegan jalan
