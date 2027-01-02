import sys,os
from PIL import Image,ImageFilter,ImageEnhance
ids,out=sys.argv[1].split(','),sys.argv[2]
for n in ids:
    a,b=[Image.open(f'o/i_{n}_{i}.png').convert('RGBA') for i in (0,1)]; W=Image.new('RGBA',(1200,900)); 
    b=ImageEnhance.Brightness(b).enhance(.8).rotate(-52,Image.BICUBIC,expand=True).resize((760,760)); a=a.rotate(-52,Image.BICUBIC,expand=True).resize((930,930))
    W.alpha_composite(b,(385,-40)); sh=Image.new('RGBA',a.size,(0,0,0,0)); sh.putalpha(a.split()[3].point(lambda v:v*.45)); sh=sh.filter(ImageFilter.GaussianBlur(14)); W.alpha_composite(sh,(75,35)) ; W.alpha_composite(a,(55,15)); bb=W.getbbox(); W=W.crop(bb); W.thumbnail((204,150),Image.LANCZOS); C=Image.new('RGBA',(208,156)); C.alpha_composite(W,((208-W.width)//2,(156-W.height)//2)); C.save(f'{out}/ic_{n}.webp',quality=84,method=6)
