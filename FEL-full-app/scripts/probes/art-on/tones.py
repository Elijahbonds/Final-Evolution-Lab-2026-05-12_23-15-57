# art-on: does the soft light change a skin's tone, on any body it reaches? One frozen frame a job, the light truly off (the switch at 0 from the start), then put on every body that
# takes it (try-tone-bodies.json, on a page built by ../swap-in/flipBuild.mjs with stylizedShading.ts#mountStylizedShading), and each surface painted flat for its mask.
#   python3 scripts/probes/art-on/tones.py <dir of pictures>      lightness, hue and the lightest twentieth against "off"; LIMIT: 2 % and 1 degree, the players' own
import sys,glob,re,numpy as np
from PIL import Image,ImageFilter
L=lambda p: np.asarray(Image.open(p).convert('RGB')).astype(float)
def lab(rgb):
    c=np.atleast_2d(rgb)/255; c=np.where(c>.04045,((c+.055)/1.055)**2.4,c/12.92); x=c@np.array([[.4124,.3576,.1805],[.2126,.7152,.0722],[.0193,.1192,.9505]]).T/np.array([.9505,1,1.089])
    f=np.where(x>.008856,np.cbrt(x),7.787*x+16/116); return np.stack([116*f[:,1]-16,500*(f[:,0]-f[:,1]),200*(f[:,1]-f[:,2])],1)
bad=0
for base in sorted(glob.glob(sys.argv[1]+'/try-*-0.6.jpg')):
    m=re.match(r'(.*-desktop|.*-portrait)-((?:face|waist|full)\w*-(?:hero|rival)-0\.6\.jpg)$',base)
    if not m: continue
    a,z=m.groups()
    for k in ('skin','hair','fabric'):
        try: M=L(f'{a}-m{k}-{z}'); P={n:L(f'{a}-{n}-{z}') for n in ('on','a','b','gloss','fixed') if glob.glob(f'{a}-{n}-{z}')}
        except FileNotFoundError: continue
        g=np.asarray(Image.fromarray((((M[...,1]>M[...,0]+15)|(M[...,1]>235))&(M[...,1]-L(f'{a}-on-{z}')[...,1]>40)).astype('uint8')*255).filter(ImageFilter.MinFilter(3)))>0
        if g.sum()<400: continue
        b=lab(L(base)[g]); out=[]
        for n,p in P.items():
            q=lab(p[g]); d=q[:,0]-b[:,0]; l=(q[:,0].mean()/b[:,0].mean()-1)*100; h=np.degrees(np.arctan2(*q[:,[2,1]].mean(0))-np.arctan2(*b[:,[2,1]].mean(0)))
            f='' if k!='skin' or (abs(l)<=2 and abs(h)<=1) else ' OVER'; bad+=f!='' and n=='on'; out.append(f'{n}: light {l:+.1f} % hue {h:+.1f} lightest twentieth {np.percentile(d,95):+.1f} L{f}')
        print(f"{a.split('/try-')[-1]:32s} {z[:-8]:18s} {k:6s} {int(g.sum()):6d} px L {b[:,0].mean():4.1f} | "+' | '.join(out))
print('skins over the limit:',bad); sys.exit(bad>0)
