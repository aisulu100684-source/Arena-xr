# Авторство ассетов

| Что | Автор | Лицензия | Источник |
|---|---|---|---|
| Карта «Палаццо Спонза» (Crytek Sponza) | Frank Meinl, Crytek; PBR-текстуры — Alexandre Pestana; glTF — Khronos Group | CRYENGINE Limited License Agreement (свободно используется в демо и обучении; для коммерческого релиза проверьте условия) | https://github.com/KhronosGroup/glTF-Sample-Assets/tree/main/Models/Sponza |
| Карта «Караван-сарай» | своя карта этой игры: план, дома и текстуры созданы кодом (public/js/maps/caravan.js) | MIT, как и код игры | — |
| Карта «Тренировочная арена» (collision-world) | авторы three.js | MIT | https://github.com/mrdoob/three.js/tree/dev/examples/models/gltf |
| Оружие: AK-47, MP5, M1911 | Stein Games — «Free Classic Weapons Pack» v1.1; доработка (разбивка на подвижные детали, масштаб, линии прицеливания, оптика M40) — проект JedBorseth/shooter | CC0 | https://stein-indie.itch.io/classic-weapons-pack, https://github.com/JedBorseth/shooter |
| Оружие: AWP (снайперская) | forestie, «AWP», Sketchfab; разбивка на детали, масштаб, линза прицела — scripts/weapon-import.py | CC-BY 4.0 | https://sketchfab.com/3d-models/awp-b7101f0325aa4b0dad8512d0ec67bfa1 |
| Оружие: Desert Eagle (пистолет) | ELIZION, «Desert Eagle», Sketchfab; разбивка на детали и масштаб — scripts/weapon-import.py | CC-BY 4.0 | https://sketchfab.com/3d-models/desert-eagle-cabde59f5cf24effaf80536e35d04e95 |
| Оружие: USP-S (пистолет с глушителем) | Joche007, «HP USP 45», Sketchfab (пистолет: геометрия, PBR-текстуры); глушитель, гравировка на затворе и глушителе, разбивка на подвижные детали — scripts/usps (build.py, textures.py, silencer.json) | CC-BY 4.0 | https://sketchfab.com/3d-models/hp-usp-45-e27cf9dcff6b411cb5e7fe0544e402e4 |
| Оружие: M4A1 | 3dmodelscc0 — «Free CC0 Guns & Explosives Pack»; доработка — JedBorseth/shooter | CC0 | https://3dmodelscc0.itch.io/free-cc0-guns-explosives-pack |
| Оружие: M870 (дробовик) | JedBorseth/shooter (смоделирован по реальным размерам), сканы поверхностей ambientCG (Lennart Demes) | CC0 | https://github.com/JedBorseth/shooter, https://ambientcg.com |
| Обвесы (прицелы, глушители, рукоять, фонарь, сошки) | Quaternius — «50 Low Poly Guns» | CC0 | https://quaternius.com, сборка GLB: https://github.com/Touhid-HZ/shooter-asset-library |
| Персонаж (солдат: тело MakeHuman, форма, бронежилет, шлем) | MakeHuman (базовая сетка и кожа), снаряжение и атлас — JedBorseth/shooter | CC0 | https://static.makehumancommunity.org/assets/assetpacks/index.html, https://github.com/JedBorseth/shooter |
| Руки от первого лица (перчатки, рукава с тканевой симуляцией, часы; тот же скелет) | MakeHuman (кисть), перчатки и рукава — JedBorseth/shooter | CC0 | https://github.com/JedBorseth/shooter |
| Скелет и анимации персонажа | Quaternius — «Universal Animation Library» (+ направленные шаги из JedBorseth/shooter) | CC0 | https://opengameart.org/content/universal-animation-library |
| Движок | three.js | MIT | https://threejs.org |
| Коллизии | three-mesh-bvh (Garrett Johnson) | MIT | https://github.com/gkjohnson/three-mesh-bvh |
| Онлайн без сервера (WebRTC + Nostr) | Trystero (Dan Motzenbecker), @noble/secp256k1 (Paul Miller) | MIT | https://github.com/dmotz/trystero |

18 авторских скинов (по два на AK-47, M4A1, AWP, Desert Eagle, USP-S, M1911, MP5, M870 и ножи) нарисованы для этого проекта кодом: `scripts/skins`, сборка — `node scripts/skins/build.mjs`. Чужие рисунки и скины из других игр не использованы.

Нож-бабочка (модель и анимации), скины, шейдер камуфляжа солдат, коллиматор, лазер, синтезированные звуки (выстрелы, перезарядка, шаги), эффекты и весь код игры написаны специально для этого проекта.

## Звуки из файлов (`public/assets/sounds`)
Предоставлены владельцем проекта (метаданные из файлов удалены):
- `hs_hit.mp3` — попадание в голову без шлема, `hs_kill.mp3` — смерть от попадания в голову без шлема, `hs_helmet.mp3` — попадание в шлем (пока не используется), `fall_dmg.mp3` — урон от падения (пока не используется). Это звуки из Counter-Strike: Global Offensive (© Valve Corporation), они не под свободной лицензией.
- `death_head.mp3` (смерть в голову) и `death.mp3` (обычная смерть) — предоставлены владельцем проекта, источник не указан.

Исходники реалистичных моделей скачивает `scripts/fetch-real-assets.sh` (закреплённый коммит), игровые файлы собирает `node scripts/build-real-assets.mjs`.

Текстура перчаток и рукавов (кожа, швы, ткань рипстоп) доработана для этого проекта.

Анимации от первого лица (доставание, перезарядка каждого ствола, осмотр) и постановка рук через IK (`public/js/viewarms.js`) сделаны для этого проекта.

## Ножи (арсенал)
- Керамбит — Diamonddogkz, «Karambit», Sketchfab, CC-BY 4.0: https://sketchfab.com/3d-models/karambit-dfd7606f189a413681305a39b8841ce8
- Боевой нож — Simon Lübeß (текстуры: Yughues), «Combat Knife», OpenGameArt, CC0: https://opengameart.org/content/combat-knife-0
- Нож Extrema Ratio — wobba89, «Extrema Ratio Knife», OpenGameArt, CC0: https://opengameart.org/content/extrema-ratio-knife
- Штык-нож M9 — Firewarden3D, «M9 Bayonet (Default)», Sketchfab, CC-BY 4.0: https://sketchfab.com/3d-models/m9-bayonet-default-36593001f0164a50a2039d9ef1e511ff
- Охотничий нож — Lucas Lauer Gallo, «Huntsman Knife», Sketchfab, CC-BY 4.0: https://sketchfab.com/3d-models/huntsman-knife-349aca4009c1430ebbb95d7205d2aa31
- Нож «Скелет» — Rzyas, «Skeleton Knife», Sketchfab, CC-BY 4.0: https://sketchfab.com/3d-models/skeleton-knife-f38a51ae78bb4393b6a7f22804457bb6
- Кукри — ELIZION, «Kukri + Skins» (вариант Original), Sketchfab, CC-BY 4.0: https://sketchfab.com/3d-models/kukri-skins-489e7231712a4c008bdc7a6cc4da06cc
- Стилет — tigeruppercut, «Stiletto Dagger», OpenGameArt, CC0: https://opengameart.org/content/stiletto-dagger
- Мачете — lucian-pavel, «PBR Machete CC0», OpenGameArt, CC0: https://opengameart.org/content/pbr-machete-cc0
- Модели переведены в GLB и выровнены скриптом scripts/knives/normalize.py (Blender); анимации доставания и осмотра сделаны вручную.

## Перчатки (3D)
- Мото — volvor, «Black Gloves», Sketchfab, CC-BY 4.0: https://sketchfab.com/3d-models/black-gloves-d4c6e50292c34d539d384d05450ab1df
- Тактические — Exactly (txyrm70), «Tactical Combat Gloves - Game Ready», Sketchfab, CC-BY 4.0: https://sketchfab.com/3d-models/5e8f53fcba864163a199fa22baa653cb
- Модели подогнаны под кисти рук и привязаны к их скелету скриптами для этого проекта. Спортивные перчатки, голые руки, часы и браслеты сделаны процедурно для этого проекта.
