#!/usr/bin/env bash
# Kumpulkan aset MakeHuman (CC0) yang dipakai blender/human.py ke satu folder untuk MHDATA.
# Pakai: tools/siapkan-makehuman.sh <clone github.com/makehumancommunity/makehuman> <folder tujuan>
set -euo pipefail
D="$(realpath "$1")/makehuman/data"; mkdir -p "$2"; cd "$2"
T="$(mktemp -d)"; trap 'rm -rf "$T"' EXIT
(cd "$T" && npm pack --silent makehuman-data@0.0.2 >/dev/null && tar xzf makehuman-data-0.0.2.tgz)
N="$T/package/public/data"
cp "$D/3dobjs/base.obj" "$D/rigs/default_weights.mhw" "$D/rigs/default.mhskel" .
mkdir -p targets skins
cp "$D"/targets/macrodetails/{asian-male-young,asian-female-young,asian-male-old}.target \
   "$D"/targets/macrodetails/universal-{male,female}-young-{averagemuscle,minmuscle,maxmuscle}-{averageweight,maxweight,minweight}.target targets/
for c in male_casualsuit0{1,2,3,4,5,6} male_worksuit01 male_elegantsuit01 female_casualsuit0{1,2} female_elegantsuit01 shoes0{1,2,3,4,5,6}; do cp -r "$N/proxies/clothes/$c" .; done
for h in short0{1,2,3,4} ponytail01 bob01; do cp -r "$N/proxies/hair/$h" .; done
for e in 001 006 010 012; do cp -r "$N/proxies/eyebrows/eyebrow$e" .; done
cp -r "$N/proxies/eyes/Low-Poly" eyes
cp -r "$N"/skins/{young_asian_male,middleage_asian_male,young_asian_female} skins/
echo "Siap: export MHDATA=$PWD"
