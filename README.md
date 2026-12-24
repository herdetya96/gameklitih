# Game kejar klitih

Game kejar-kejaran motor di jalanan malam Jogja. Tahap saat ini: karakter dan motor.

![Adegan kejar-kejaran](docs/chase.png)

- `blender/`: script pembuat model (butuh `pip install bpy`, Python 3.13)
  - `python blender/export.py [nama]` menulis `.blend` dan `.glb` ke `assets/`
  - `python blender/render.py chase x keluar.png 900 24` merender adegan jalan; `mas_jaga ride keluar.png` untuk satu karakter
- `assets/characters/`: `mas_jaga`, `si_joki`, `si_boncenger` (rigged; clip `idle`, `ride`, dan `ride_swing` untuk boncenger)
- `assets/bikes/`: `motor_bebek`, `motor_matic` (node `_front` untuk setang, `_wheelF`/`_wheelR` untuk roda)
- `viewer.html`: viewer 3D, jalankan lewat server lokal

Karakter dan motor memakai titik asal yang sama: taruh di transform yang sama, pengendara langsung duduk pas.
