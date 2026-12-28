"""python kisi.py <awalan> <jumlah>: gabung hasil/<awalan>0.png dst. jadi hasil/kisi.png"""
import sys, os
from PIL import Image
D = os.path.join(os.path.dirname(os.path.abspath(__file__)), "hasil"); t, n = sys.argv[1], int(sys.argv[2])
O = Image.new("RGB", (2100, 438 * ((n + 2) // 3)))
for i in range(n): O.paste(Image.open(f"{D}/{t}{i}.png").convert("RGB").resize((700, 438)), (i % 3 * 700, i // 3 * 438))
O.save(f"{D}/kisi.png")
