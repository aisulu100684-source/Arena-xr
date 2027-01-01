# Стандартные перчатки
Ровная кожа со швами, запечённая в `public/assets/gloves/std*`.

1. `arms.npz` — геометрия рук из игры (атрибуты position, normal, uv, aFlat, aGlove, aGlove2, индексы I и роли role).
2. `prep.py` → `hand.npz` (правая кисть, сваренная).
3. `cloth.py flat.npz 0` — ровная форма; с числом шагов больше нуля считает складки ткани.
4. `bake.py flat.npz out 2048 r=.060 g=.062 b=.070 ro=.66 wear=.55 crease=.25 spot=.05 low=0 flat=170`
   → `std_n` (нормаль и шероховатость), `std_c` (цвет), `_s` — для телефона, `std.bin` — форма.

Сканы кожи (Poly Haven, CC0) кладутся в `ph/`. После пересчёта поднять `STD_VER` в `viewarms.js`.
