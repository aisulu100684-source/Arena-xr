#!/usr/bin/env bash
# Собирает папку site/ — версию для публикации как сайт на claude.ai:
# без server.js и без копии three.js (библиотеки грузятся с cdn.jsdelivr.net).
set -euo pipefail
cd "$(dirname "$0")/.."
THREE=$(node -p "require('./node_modules/three/package.json').version")
BVH=$(node -p "require('./node_modules/three-mesh-bvh/package.json').version")
rm -rf site && mkdir -p site
cp -r public/index.html public/style.css public/config.js public/js public/assets site/
python3 - "$THREE" "$BVH" <<'PY'
import sys, re
three, bvh = sys.argv[1], sys.argv[2]
p = 'site/index.html'; s = open(p, encoding='utf-8').read()
s = s.replace('"./vendor/three/build/three.module.min.js"', f'"https://cdn.jsdelivr.net/npm/three@{three}/build/three.module.min.js"')
s = s.replace('"./vendor/three/addons/"', f'"https://cdn.jsdelivr.net/npm/three@{three}/examples/jsm/"')
s = s.replace('"./vendor/three-mesh-bvh/index.module.js"', f'"https://cdn.jsdelivr.net/npm/three-mesh-bvh@{bvh}/build/index.module.js"')
assert 'vendor/' not in s, 'importmap не переписан'
open(p, 'w', encoding='utf-8').write(s)
PY
# claude.ai не отдаёт .glb — переводим модели в glTF-JSON с текстурами .webp/.png
for f in $(find site/assets -name '*.glb'); do
  node scripts/glb-to-gltf.mjs "$f" "${f%.glb}.json" >/dev/null && rm "$f"
done
sed -i 's/\.glb\b/.json/g' site/js/assets.js site/js/world.js
! grep -n '\.glb' site/js/*.js
echo "site/ готов: three@$THREE, three-mesh-bvh@$BVH"; du -sh site
