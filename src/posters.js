// Paste-ups and wall lettering, drawn once into an atlas for the wall shader.
import * as T from 'three';
export function posterAtlas() {
  const c = document.createElement('canvas'); c.width = c.height = 1024; const g = c.getContext('2d'); g.textAlign = 'center'; g.textBaseline = 'middle';
  const F = 'Anton, Impact, "Arial Narrow", sans-serif', B = 'Rubik, Arial, sans-serif';
  const fit = (t, w, s, f = F, wt = '400') => { do { g.font = `${wt} ${s}px ${f}`; s -= 2; } while (g.measureText(t).width > w && s > 8); };
  const P = [
    ['#E9DFC0', '#17130F', (w, h) => { line('KONSER', .16, 74); line('CAMPURSARI', .30, 46); g.fillStyle = '#B3231C'; g.beginPath(); g.arc(w / 2, h * .55, 62, 0, 7); g.fill(); g.fillStyle = '#E9DFC0'; g.beginPath(); g.arc(w / 2, h * .55, 20, 0, 7); g.fill(); g.fillStyle = '#17130F'; line('ALUN-ALUN KIDUL', .80, 30); line('GRATIS', .91, 34); }],
    ['#F2C81E', '#111', (w, h) => { line('SEDOT', .20, 96); line('WC', .46, 130); line('CEPAT, 24 JAM', .72, 34); line('TANYA RT SETEMPAT', .86, 24); }],
    ['#F4F1E8', '#123F86', (w, h) => { line('KOST', .20, 100); line('PUTRA', .42, 68); g.fillStyle = '#B8201A'; line('KOSONG 2 KAMAR', .62, 34); g.fillStyle = '#123F86'; line('Dekat kampus', .75, 26, B); line('Bebas nyamuk', .86, 26, B); }],
    ['#C8282A', '#FFF3D6', (w, h) => { line('BADUT', .18, 92); line('ULANG TAHUN', .38, 44); g.beginPath(); g.arc(w / 2, h * .62, 58, 0, 7); g.fill(); g.fillStyle = '#C8282A'; g.beginPath(); g.arc(w / 2, h * .64, 16, 0, 7); g.fill(); g.fillStyle = '#FFF3D6'; line('BISA SULAP', .90, 34); }],
    ['#1F6B4A', '#F6E9B8', (w, h) => { line('PASAR MALAM', .16, 52); g.lineWidth = 7; g.strokeStyle = '#F6E9B8'; g.beginPath(); g.arc(w / 2, h * .50, 74, 0, 7); g.stroke(); for (let i = 0; i < 8; i++) { const a = i * .785; g.beginPath(); g.moveTo(w / 2, h * .5); g.lineTo(w / 2 + Math.cos(a) * 74, h * .5 + Math.sin(a) * 74); g.stroke(); } line('SEKATEN', .83, 58); }],
    ['#EDEBE4', '#222', (w, h) => { line('LES PRIVAT', .16, 54); line('MATEMATIKA', .32, 40); line('GAMELAN', .44, 40); line('NYETIR', .56, 40); g.fillStyle = '#B8201A'; line('SABAR', .76, 84); }],
    ['#20242C', '#F2B63A', (w, h) => { line('NGOPI', .20, 92); line('SAMPAI', .40, 56); line('SUBUH', .58, 88); g.fillStyle = '#fff'; line('Rp3.000 sudah gula', .84, 26, B); }],
    ['#F4F1E8', '#111', (w, h) => { g.fillStyle = '#B8201A'; line('WASPADA', .17, 74); g.fillStyle = '#111'; line('LAPOR POS RONDA', .38, 36); line('KALAU ADA', .52, 34); line('YANG MENCURIGAKAN', .64, 28); g.fillStyle = '#1F6B4A'; line('JAGA WARGA', .85, 50); }],
  ];
  let W = 256, H = 384; const line = (t, y, s, f, wt) => { fit(t, W - 34, s, f, f ? '700' : '400'); g.fillText(t, W / 2, H * y); };
  P.forEach(([bg, fg, draw], i) => {
    g.save(); g.translate(i % 4 * 256, Math.floor(i / 4) * 384); g.beginPath(); g.rect(0, 0, 256, 384); g.clip(); g.fillStyle = bg; g.fillRect(0, 0, 256, 384); g.strokeStyle = fg; g.lineWidth = 5; g.strokeRect(9, 9, 238, 366); g.fillStyle = fg; draw(256, 384);
    for (let k = 0; k < 90; k++) { g.fillStyle = `rgba(${k % 2 ? '255,250,235' : '20,14,8'},${.04 + (k % 5) * .02})`; g.fillRect((k * 83) % 256, (k * 137) % 384, 2 + k % 3, 10 + (k * 29) % 70); } g.restore();
  });
  // two lines of lettering with a transparent ground
  const tag = (x, t, fill, edge, sub) => { g.save(); g.translate(x, 768); g.beginPath(); g.rect(0, 0, 512, 256); g.clip(); g.translate(256, 118); g.rotate(-.05); g.transform(1, 0, -.18, 1, 0, 0); g.lineJoin = 'round'; fit(t, 430, 150); g.lineWidth = 26; g.strokeStyle = edge; g.strokeText(t, 0, 0); const q = g.createLinearGradient(0, -70, 0, 70); q.addColorStop(0, fill[0]); q.addColorStop(1, fill[1]); g.fillStyle = q; g.fillText(t, 0, 0); g.lineWidth = 3; g.strokeStyle = '#fff9'; g.strokeText(t, -3, -4); g.fillStyle = edge; fit(sub, 300, 34); g.fillText(sub, 40, 100); for (let i = 0; i < 9; i++) { g.fillStyle = fill[1]; g.fillRect(-190 + i * 47, 48, 4, 14 + i * 37 % 50); } g.restore(); };
  tag(0, 'ISTIMEWA', ['#F2C81E', '#D9601A'], '#14222E', 'jogja, selalu pulang'); tag(512, 'ORA NGEBUT', ['#5FC6D8', '#1E5FB4'], '#1A1220', 'alon-alon waton kelakon');
  const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; t.anisotropy = 4; return t;
}
