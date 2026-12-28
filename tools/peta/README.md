# Peta jalan asli

Membuat `src/peta.js`: di mana tiap jalan dan tikungan sebenarnya berada.

1. `garis.py` memasangkan tiap potong jalan di `src/plan.js` dengan garis aslinya, titik demi titik (meter ke timur dan selatan dari Titik Nol). Ubah di sini kalau jalannya berubah.
2. `node --experimental-default-type=module plan.mjs` menulis `plan.json` dari `src/plan.js`.
3. `python fit.py 3 .5` mencocokkan dan menulis `src/peta.js` (butuh `numpy scipy`, sekitar 10 detik). Angka pertama: kehalusan, lebih kecil lebih persis. Angka kedua: seberapa keras bangunan dijaga supaya tidak gepeng. Tambah `-n` untuk melihat angkanya saja. `terlipat` harus 0.

Data mentah untuk membaca koordinat baru: `python ov.py && python get.py` mengunduh ruas jalan Jogja dari Overture Maps ke `jogja.json` (butuh `pyarrow requests shapely`). Titik nolnya lintang -7.8014, bujur 110.3647.

Data jalan © kontributor OpenStreetMap (ODbL), lewat Overture Maps.
