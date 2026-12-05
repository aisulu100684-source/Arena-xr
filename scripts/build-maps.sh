#!/usr/bin/env bash
# Как были подготовлены карты (нужно только если хотите пересобрать их из исходников).
# Исходник Sponza: https://github.com/KhronosGroup/glTF-Sample-Assets/tree/main/Models/Sponza
# Использование: bash scripts/build-maps.sh путь/к/Sponza.gltf
set -euo pipefail
SRC="${1:?Укажите путь к Sponza.gltf}"
OUT=public/assets/maps
TMP=$(mktemp -d)
npx gltf-transform resize "$SRC" "$TMP/hq1.glb" --width 1024 --height 1024
npx gltf-transform webp "$TMP/hq1.glb" "$TMP/hq2.glb" --quality 82
npx gltf-transform meshopt "$TMP/hq2.glb" "$OUT/sponza-hq.glb"
npx gltf-transform resize "$SRC" "$TMP/lq1.glb" --width 512 --height 512
npx gltf-transform webp "$TMP/lq1.glb" "$TMP/lq2.glb" --quality 75
npx gltf-transform meshopt "$TMP/lq2.glb" "$OUT/sponza-lq.glb"
rm -rf "$TMP"
echo "Готово: $OUT/sponza-hq.glb и $OUT/sponza-lq.glb"
