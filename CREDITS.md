# Авторство ассетов

| Что | Автор | Лицензия | Источник |
|---|---|---|---|
| Карта «Палаццо Спонза» (Crytek Sponza) | Frank Meinl, Crytek; PBR-текстуры — Alexandre Pestana; glTF — Khronos Group | CRYENGINE Limited License Agreement (свободно используется в демо и обучении; для коммерческого релиза проверьте условия) | https://github.com/KhronosGroup/glTF-Sample-Assets/tree/main/Models/Sponza |
| Карта «Тренировочная арена» (collision-world) | авторы three.js | MIT | https://github.com/mrdoob/three.js/tree/dev/examples/models/gltf |
| Оружие: AK-47, M1911, MP5, M700/M40 (снайперская) | Stein Games — «Free Classic Weapons Pack» v1.1; доработка (разбивка на подвижные детали, масштаб, линии прицеливания, оптика M40) — проект JedBorseth/shooter | CC0 | https://stein-indie.itch.io/classic-weapons-pack, https://github.com/JedBorseth/shooter |
| Оружие: M4A1 | 3dmodelscc0 — «Free CC0 Guns & Explosives Pack»; доработка — JedBorseth/shooter | CC0 | https://3dmodelscc0.itch.io/free-cc0-guns-explosives-pack |
| Оружие: M870 (дробовик) | JedBorseth/shooter (смоделирован по реальным размерам), сканы поверхностей ambientCG (Lennart Demes) | CC0 | https://github.com/JedBorseth/shooter, https://ambientcg.com |
| Обвесы (прицелы, глушители, рукоять, фонарь, сошки) | Quaternius — «50 Low Poly Guns» | CC0 | https://quaternius.com, сборка GLB: https://github.com/Touhid-HZ/shooter-asset-library |
| Персонаж (солдат: тело MakeHuman, форма, бронежилет, шлем) | MakeHuman (базовая сетка и кожа), снаряжение и атлас — JedBorseth/shooter | CC0 | https://static.makehumancommunity.org/assets/assetpacks/index.html, https://github.com/JedBorseth/shooter |
| Руки от первого лица (перчатки, рукава с тканевой симуляцией, часы; тот же скелет) | MakeHuman (кисть), перчатки и рукава — JedBorseth/shooter | CC0 | https://github.com/JedBorseth/shooter |
| Скелет и анимации персонажа | Quaternius — «Universal Animation Library» (+ направленные шаги из JedBorseth/shooter) | CC0 | https://opengameart.org/content/universal-animation-library |
| Движок | three.js | MIT | https://threejs.org |
| Коллизии | three-mesh-bvh (Garrett Johnson) | MIT | https://github.com/gkjohnson/three-mesh-bvh |
| Онлайн без сервера (WebRTC + Nostr) | Trystero (Dan Motzenbecker), @noble/secp256k1 (Paul Miller) | MIT | https://github.com/dmotz/trystero |

Нож-бабочка (модель и анимации), скины, шейдер камуфляжа солдат, коллиматор, лазер, звуки, эффекты и весь код игры написаны специально для этого проекта.

Исходники реалистичных моделей скачивает `scripts/fetch-real-assets.sh` (закреплённый коммит), игровые файлы собирает `node scripts/build-real-assets.mjs`.

Анимации от первого лица (доставание, перезарядка каждого ствола, осмотр) и постановка рук через IK (`public/js/viewarms.js`) сделаны для этого проекта.

## Ножи (арсенал)
- Керамбит — JoshAS, «Karambit Knife», OpenGameArt, CC-BY 3.0: https://opengameart.org/content/karambit-knife
- Боевой нож — Simon Lübeß (текстуры: Yughues), «Combat Knife», OpenGameArt, CC0: https://opengameart.org/content/combat-knife-0
- Нож Extrema Ratio — wobba89, «Extrema Ratio Knife», OpenGameArt, CC0: https://opengameart.org/content/extrema-ratio-knife
- Штык-нож M9 — khairul169, «M9 Knife PBR», OpenGameArt, CC0: https://opengameart.org/content/m9-knife-pbr
- Стилет — tigeruppercut, «Stiletto Dagger», OpenGameArt, CC0: https://opengameart.org/content/stiletto-dagger
- Мачете — lucian-pavel, «PBR Machete CC0», OpenGameArt, CC0: https://opengameart.org/content/pbr-machete-cc0
- Модели переведены в GLB и выровнены скриптом scripts/knives/normalize.py (Blender); анимации доставания и осмотра сделаны вручную.
