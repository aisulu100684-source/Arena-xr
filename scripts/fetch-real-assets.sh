#!/usr/bin/env bash
# Скачивает исходники реалистичных моделей (все CC0) в .cache/real-src.
# Источник — открытый проект JedBorseth/shooter, закреплённый на конкретном коммите;
# происхождение каждой модели описано в CREDITS.md.
set -euo pipefail
cd "$(dirname "$0")/.."
REV=c279f3e0274a850fac9a680760fef269fc106c00
BASE="https://media.githubusercontent.com/media/JedBorseth/shooter/$REV/godot/assets"
OUT=.cache/real-src
FILES=(
  weapons/ak47/ak47.glb weapons/ak47/ak47_albedo.png weapons/ak47/ak47_normal.png weapons/ak47/ak47_orm.png
  weapons/ak47/ak47_cover_albedo.png weapons/ak47/ak47_cover_normal.png weapons/ak47/ak47_cover_orm.png
  weapons/m4/m4.glb weapons/m4/m4_albedo.png weapons/m4/m4_normal.png weapons/m4/m4_orm.png
  weapons/pdw9/pdw9.glb weapons/pdw9/pdw9_albedo.png weapons/pdw9/pdw9_normal.png weapons/pdw9/pdw9_orm.png
  weapons/pistol/pistol.glb weapons/pistol/pistol_albedo.png weapons/pistol/pistol_normal.png weapons/pistol/pistol_orm.png
  weapons/m870/m870.glb weapons/m870/m870_albedo.png weapons/m870/m870_normal.png weapons/m870/m870_orm.png
  weapons/m40/m40.glb weapons/m40/m40_albedo.png weapons/m40/m40_normal.png weapons/m40/m40_orm.png
  weapons/m40/m40_scope_albedo.png weapons/m40/m40_scope_normal.png weapons/m40/m40_scope_orm.png
  weapons/shared/cartridge_albedo.png weapons/shared/cartridge_orm.png
  characters/soldier/soldier.glb characters/soldier/soldier_albedo.png characters/soldier/soldier_normal.png characters/soldier/soldier_orm.png
  characters/animations/ual1.glb characters/animations/gait.glb
  characters/arms/arms.glb characters/arms/arms_albedo.png characters/arms/arms_normal.png characters/arms/arms_orm.png
)
for f in "${FILES[@]}"; do
  dst="$OUT/$f"; [ -s "$dst" ] && continue
  mkdir -p "$(dirname "$dst")"
  echo "↓ $f"; curl -fsSL --retry 3 -o "$dst" "$BASE/$f"
done
# маркеры (дуло, крепление прицела, хваты) лежат обычными текстовыми файлами
for w in ak47 m4 pdw9 pistol m870 m40; do
  dst="$OUT/weapons/$w/$w.json"; [ -s "$dst" ] && continue
  curl -fsSL --retry 3 -o "$dst" "https://raw.githubusercontent.com/JedBorseth/shooter/$REV/godot/assets/weapons/$w/$w.json"
done
echo "готово: $OUT"
