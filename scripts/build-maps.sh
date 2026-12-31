#!/usr/bin/env bash
# Пересборка карт из исходников (нужна, только если вы меняете карты в scripts/maps).
#   bash scripts/build-maps.sh <sands|caravan|arena|sponza> <рабочая папка> [папка исходника Sponza]
# Нужны: node, npm-пакет meshoptimizer (MESHOPT=путь к index.js) и python с numpy, opencv-python, scipy, embreex, pyoidn.
# В рабочей папке должны лежать albedo.json (его пишет textures.py) и <карта>_sky.npy (его пишет sky.py).
# Черновой расчёт света — добавьте FAST=1 (около минуты, начисто — 3–5 минут).
set -euo pipefail
M="${1:?Укажите карту}"; W="${2:?Укажите рабочую папку}"; S="$(cd "$(dirname "$0")" && pwd)/maps"; OUT="$S/../../public/assets/maps"
if [ "$M" = sponza ]; then python3 "$S/sponza.py" "${3:?Папка с Sponza.gltf (Khronos glTF-Sample-Assets)}" "$W" "$OUT/tex"; else node "$S/dump.mjs" "$M" "$W"; fi
python3 "$S/bake.py" "$M" "$W" ${FAST:+--fast}
# что откуда видно (около 5 минут), затем обычная сборка и облегчённая — для слабых телефонов
python3 "$S/pvs.py" "$M" "$W"
python3 "$S/pack.py" "$M" "$W" "$OUT"
python3 "$S/pack.py" "$M" "$W" "$OUT" lite
