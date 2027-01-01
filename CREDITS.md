# Авторство ассетов

| Что | Автор | Лицензия | Источник |
|---|---|---|---|
| Карта «Палаццо Спонза» (Crytek Sponza) | Frank Meinl, Crytek; PBR-текстуры — Alexandre Pestana; glTF — Khronos Group | CRYENGINE Limited License Agreement (свободно используется в демо и обучении; для коммерческого релиза проверьте условия) | https://github.com/KhronosGroup/glTF-Sample-Assets/tree/main/Models/Sponza |
| Карта «Пески» | своя карта этой игры: план и дома собраны кодом (`scripts/maps/sands.mjs`), свет просчитан `scripts/maps/bake.py` | MIT, как и код игры | — |
| Карта «Караван-сарай» | своя карта этой игры: план и дома собраны кодом (`scripts/maps/caravan.mjs`), свет просчитан `scripts/maps/bake.py` | MIT, как и код игры | — |
| Карта «Тренировочная арена» (планировка — collision-world) | авторы three.js; отделка, предметы и промзона вокруг — код этой игры (`scripts/maps/arena.mjs`) | MIT | https://github.com/mrdoob/three.js/tree/dev/examples/models/gltf |
| Фотографические текстуры стен, камня, дерева, металла и ткани, небо карт, предметы (бочки, ящики, кувшины, фонари, кондиционеры, мебель и другие) | Poly Haven (polyhaven.com); подгонка цвета, уменьшение и общий атлас — `scripts/maps/textures.py`, `sky.py`, `props_blend.py`, `props_atlas.py` | CC0 | https://polyhaven.com |
| Фактура кожи стандартных перчаток (fabric_leather_02, leather_white, brown_leather) | Poly Haven (polyhaven.com); рисунок швов и запекание — `scripts/gloves/bake.py` | CC0 | https://polyhaven.com |
| Оружие: AK-47, MP5, M1911 | Stein Games — «Free Classic Weapons Pack» v1.1; доработка (разбивка на подвижные детали, масштаб, линии прицеливания, оптика M40) — проект JedBorseth/shooter | CC0 | https://stein-indie.itch.io/classic-weapons-pack, https://github.com/JedBorseth/shooter |
| Оружие: AWP (снайперская) | forestie, «AWP», Sketchfab; разбивка на детали, масштаб, линза прицела — scripts/weapon-import.py | CC-BY 4.0 | https://sketchfab.com/3d-models/awp-b7101f0325aa4b0dad8512d0ec67bfa1 |
| Оружие: Desert Eagle (пистолет) | ELIZION, «Desert Eagle», Sketchfab; разбивка на детали и масштаб — scripts/weapon-import.py, неподвижная мушка и патроны в магазине — scripts/weapons/deagle-fix.py | CC-BY 4.0 | https://sketchfab.com/3d-models/desert-eagle-cabde59f5cf24effaf80536e35d04e95 |
| Оружие: USP-S (пистолет с глушителем) | Joche007, «HP USP 45», Sketchfab (пистолет: геометрия, PBR-текстуры); глушитель, гравировка на затворе и глушителе, разбивка на подвижные детали — scripts/usps (build.py, textures.py, silencer.json) | CC-BY 4.0 | https://sketchfab.com/3d-models/hp-usp-45-e27cf9dcff6b411cb5e7fe0544e402e4 |
| Оружие: Glock-18 (пистолет) | Denzo082, «Glok_18 \| Low Poly Game Ready Pistol», Sketchfab; разбивка на подвижные детали, магазин с патронами, масштаб — scripts/weapons/glock.py | CC-BY 4.0 | https://sketchfab.com/3d-models/glok-18-low-poly-game-ready-pistol-2bef29b72ba742b2a35d543664aff859 |
| Оружие: M4A1 | 3dmodelscc0 — «Free CC0 Guns & Explosives Pack»; доработка — JedBorseth/shooter | CC0 | https://3dmodelscc0.itch.io/free-cc0-guns-explosives-pack |
| Оружие: M870 (дробовик) | JedBorseth/shooter (смоделирован по реальным размерам), сканы поверхностей ambientCG (Lennart Demes) | CC0 | https://github.com/JedBorseth/shooter, https://ambientcg.com |
| Обвесы (прицелы, глушители, рукоять, фонарь, сошки) | Quaternius — «50 Low Poly Guns» | CC0 | https://quaternius.com, сборка GLB: https://github.com/Touhid-HZ/shooter-asset-library |
| Персонаж (солдат: тело MakeHuman, форма, бронежилет, шлем) | MakeHuman (базовая сетка и кожа), снаряжение и атлас — JedBorseth/shooter | CC0 | https://static.makehumancommunity.org/assets/assetpacks/index.html, https://github.com/JedBorseth/shooter |
| Руки от первого лица (перчатки, рукава с тканевой симуляцией, часы; тот же скелет) | MakeHuman (кисть), перчатки и рукава — JedBorseth/shooter | CC0 | https://github.com/JedBorseth/shooter |
| Скелет и анимации персонажа | Quaternius — «Universal Animation Library» (+ направленные шаги из JedBorseth/shooter) | CC0 | https://opengameart.org/content/universal-animation-library |
| Движок | three.js | MIT | https://threejs.org |
| Коллизии | three-mesh-bvh (Garrett Johnson) | MIT | https://github.com/gkjohnson/three-mesh-bvh |
| Онлайн без сервера (WebRTC + Nostr) | Trystero (Dan Motzenbecker), @noble/secp256k1 (Paul Miller) | MIT | https://github.com/dmotz/trystero |

21 авторский скин (по три на AK-47, AWP и ножи, по два на M4A1, Desert Eagle, USP-S, M1911, MP5 и M870) нарисован для этого проекта кодом: `scripts/skins`, сборка — `node scripts/skins/build.mjs` (плетёнка скина «Сага» — `scripts/skins/knot.py`). Чужие рисунки и скины из других игр не использованы.

Нож-бабочка (модель и анимации), скины, шейдер камуфляжа солдат, коллиматор, лазер, эффекты и весь код игры написаны специально для этого проекта.

## Звуки игры (`public/assets/sounds/sfx.pack`)
Собраны для этого проекта скриптом `scripts/sounds/build.py` из свободных записей с OpenGameArt; звуки других игр в них не использованы. Свист ножа, рикошеты, писк бомбы и низ взрыва синтезированы.
- Выстрелы сведены из таких записей (обрезаны, изменены высота и громкость, наложены друг на друга):
  - Q009, «Q009's weapon sounds», CC-BY-SA 3.0: https://opengameart.org/content/q009s-weapon-sounds — АК, M4, MP5, Glock, USP, 1911, дробовик, взрыв осколочной гранаты
  - Michel Baradari (apollo-music.de), «Chaingun, pistol, rifle, shotgun shots», CC-BY 3.0: https://opengameart.org/content/chaingun-pistol-rifle-shotgun-shots — AWP, Deagle, выстрелы с глушителем
  - «Superpowers assets sound effects», CC0: https://opengameart.org/content/superpowers-assets-sound-effects · «25 CC0 bang / firework SFX», CC0: https://opengameart.org/content/25-cc0-bang-firework-sfx
  - «The Free Firearm Sound Library», Ben Jaszczak, Brian Nelson, Kevin Heras, Matthew Nanney, CC0: https://opengameart.org/content/the-free-firearm-sound-library
  - Полученные выстрелы с записями Q009 (`ak`, `m4`, `smg`, `glock`, `usp`, `m1911`, `shotgun`) и взрывы `nade_he` распространяются на тех же условиях — CC-BY-SA 3.0: https://creativecommons.org/licenses/by-sa/3.0/
- Затвор и магазин AWP, магазин M4 — Restrained Firearms Soundpack, https://envalid.com, CC-BY 4.0 (обрезано): https://github.com/sakkaku/restrained-firearms-soundpack
- Затвор пистолета — «Handling Guns», CC-BY-SA 3.0 (обрезано): https://opengameart.org/content/handling-guns
- Помпа дробовика, магазины и затворы АК и M4 — Mike Koenig (SoundBible.com), CC-BY 3.0 (обрезано): https://opengameart.org/content/shotgun-shoot-reload
- Патроны дробовика и щелчки, CC0: https://opengameart.org/content/shotgun-reload-sound-effects · https://opengameart.org/content/equipment-clicks-ii · https://opengameart.org/content/equipment-clicks-iii
- Шаги — «Fantozzi's Footsteps», CC0: https://opengameart.org/content/fantozzis-footsteps-grasssand-stone
- Удары — qubodup, «Impact», CC0: https://opengameart.org/content/impact · взрыв (один слой) — «100 CC0 SFX», CC0: https://opengameart.org/content/100-cc0-sfx
- Попадания пуль в игрока: ValhallaProject, «Body impacts», CC-BY 4.0 (обрезано, изменены высота и тембр): https://freesound.org/people/ValhallaProject/sounds/761506/ · «8 wet squish, slurp impacts», Independent.nu, CC0: https://opengameart.org/content/8-wet-squish-slurp-impacts · Will Leamon, «Fleshy Fight Sounds», OGA-BY 3.0 (обрезано): https://opengameart.org/content/fleshy-fight-sounds
- Шорох ткани — Vinrax, «Cloth swing sounds», CC-BY 3.0 (обрезано и обработано): https://opengameart.org/content/cloth-swing-sounds

- Гранаты (чека, броски, отскоки, стекло, хлопки, огонь): собраны из тех же записей CC0 — «100 CC0 SFX» https://opengameart.org/content/100-cc0-sfx, Superpowers, «25 CC0 bang / firework SFX», «Equipment clicks» — и синтеза; модели, значки, дым, огонь и анимации рук сделаны для этого проекта.

## Звуки из файлов (`public/assets/sounds`)
Предоставлены владельцем проекта (метаданные из файлов удалены):
- `hs_hit.mp3` — попадание в голову без шлема, `hs_kill.mp3` — смерть от попадания в голову без шлема, `hs_helmet.mp3` — попадание в шлем (пока не используется), `fall_dmg.mp3` — урон от падения (пока не используется). Это звуки из Counter-Strike: Global Offensive (© Valve Corporation), они не под свободной лицензией.
- `death_head.mp3` (смерть в голову) и `death.mp3` (обычная смерть) — предоставлены владельцем проекта, источник не указан.

Исходники реалистичных моделей скачивает `scripts/fetch-real-assets.sh` (закреплённый коммит), игровые файлы собирает `node scripts/build-real-assets.mjs`.

Текстура перчаток и рукавов (кожа, швы, ткань рипстоп) доработана для этого проекта.

Анимации от первого лица (доставание, перезарядка каждого ствола, осмотр) и постановка рук через IK (`public/js/viewarms.js`) сделаны для этого проекта.

## Ножи (арсенал)
- Керамбит — Diamonddogkz, «Karambit», Sketchfab, CC-BY 4.0: https://sketchfab.com/3d-models/karambit-dfd7606f189a413681305a39b8841ce8
- Нож-бабочка, стилет, «Скелет», кукри, Боуи и «Номад» — модели и текстуры сделаны для этого проекта кодом: `scripts/knives`, сборка — `python3 scripts/knives/build.py`
- Нож Extrema Ratio — wobba89, «Extrema Ratio Knife», OpenGameArt, CC0: https://opengameart.org/content/extrema-ratio-knife
- Штык-нож M9 — Firewarden3D, «M9 Bayonet (Default)», Sketchfab, CC-BY 4.0: https://sketchfab.com/3d-models/m9-bayonet-default-36593001f0164a50a2039d9ef1e511ff
- Охотничий нож — Lucas Lauer Gallo, «Huntsman Knife», Sketchfab, CC-BY 4.0: https://sketchfab.com/3d-models/huntsman-knife-349aca4009c1430ebbb95d7205d2aa31
- Мачете — lucian-pavel, «PBR Machete CC0», OpenGameArt, CC0: https://opengameart.org/content/pbr-machete-cc0
- Модели переведены в GLB и выровнены скриптом scripts/knives/normalize.py (Blender); анимации доставания и осмотра сделаны вручную.

## Перчатки (3D)
- Мото — volvor, «Black Gloves», Sketchfab, CC-BY 4.0: https://sketchfab.com/3d-models/black-gloves-d4c6e50292c34d539d384d05450ab1df
- Тактические — Exactly (txyrm70), «Tactical Combat Gloves - Game Ready», Sketchfab, CC-BY 4.0: https://sketchfab.com/3d-models/5e8f53fcba864163a199fa22baa653cb
- Модели подогнаны под кисти рук и привязаны к их скелету скриптами для этого проекта. Спортивные перчатки, голые руки, часы и браслеты сделаны процедурно для этого проекта.

## Экран выбора стороны
- Значки: [game-icons.net](https://game-icons.net) (Lorc, Delapouite и другие авторы), лицензия CC BY 3.0. Эмблемы команд собраны из них и своей звезды.
- Шрифт: Sofia Sans (The Sofia Sans Project Authors), лицензия SIL OFL 1.1 — `public/assets/fonts/OFL.txt`.

## Брелоки

Фигурки брелоков (`public/assets/charms`) — собственные модели проекта, создаются скриптом `scripts/charms/charms.py`.
