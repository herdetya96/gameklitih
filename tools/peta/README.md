# Peta jalan asli

Membuat `src/peta.js`: di mana tiap persimpangan sebenarnya berada.

1. `python ov.py && python get.py` mengunduh ruas jalan Jogja dari Overture Maps ke `jogja.json` (butuh `pyarrow requests shapely`)
2. Isi `plan.json` dari `src/plan.js` (`node --experimental-default-type=module plan.mjs`)
3. `python save.py 25` mencocokkan dan menulis `src/peta.js` (butuh `numpy scipy pillow`). Angka lebih kecil lebih persis, tapi pandangan jauh lebih melar.

Titik persimpangan ada di `nodes.py`. Data jalan © kontributor OpenStreetMap (ODbL), lewat Overture Maps.
