# python3 scripts/knives/build.py [butterfly ...] -> public/assets/weapons/knives/<имя>.glb
import sys, os, importlib
D = os.path.dirname(os.path.abspath(__file__)); sys.path[:0] = [D, D + '/models']; import kit
out = os.path.join(D, '../../public/assets/weapons/knives'); os.makedirs(out, exist_ok=True)
for n in sys.argv[1:] or sorted(f[:-3] for f in os.listdir(D + '/models') if f.endswith('.py')):
    m = importlib.import_module(n); kit.build(f'{out}/{n}.glb', m.P, getattr(m, 'PPM', 8), getattr(m, 'ATLAS', (2048, 1024)))
