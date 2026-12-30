# art-on: did the shading change the colour a player picked? The same frozen frame with the shading on (shots.mts), off, and with each surface painted flat (try-tone.json,
# hold.sh tag try-tone-*): the mean colour of the skin, the hair and the cloth, as lightness, hue and strength of colour against the first of V.
#   (a mask of the hair can come from the first pictures of the same style) V=off,,a,b python3 scripts/probes/art-on/tone.py try-tone- dark2 mid2 light2   (run beside the pictures: one/<tag>-onevone-portrait-...jpg)
import sys,numpy as np,colorsys
from PIL import Image
def L(p): return np.asarray(Image.open(p).convert('RGB')).astype(float)
def lab(rgb):
    c=np.array(rgb)/255; c=np.where(c>.04045,((c+.055)/1.055)**2.4,c/12.92); M=np.array([[.4124,.3576,.1805],[.2126,.7152,.0722],[.0193,.1192,.9505]]); x=M@c/np.array([.9505,1,1.089]); f=np.where(x>.008856,np.cbrt(x),7.787*x+16/116); return 116*f[1]-16,500*(f[0]-f[1]),200*(f[1]-f[2])
for t in sys.argv[2:]:
  for view in ('facealone','waistalone'):
    p=lambda n: f'one/{sys.argv[1]}{t}-onevone-portrait{"-"+n if n else ""}-{view}-hero-0.6.jpg'
    if 'dunk' in t: p=(lambda q: lambda n: q(n).replace('onevone','dunk'))(p)
    names=sys.argv[0] and __import__('os').environ.get('V',',on,k8,k6,k8w,k8h').split(',')
    try: ms=L(p('mskin')); mh=L(p('mhair')); mf=L(p('mfabric'))
    except Exception as e: print(t,view,e); continue
    from PIL import ImageFilter
    b0=L(p(names[1])); g=lambda a: np.asarray(Image.fromarray((((a[...,1]>235)&(np.abs(a-b0).sum(2)>-1)&(a[...,2]>150))*255).astype('uint8')).filter(ImageFilter.MinFilter(9)))>0
    M={'skin':g(ms),'hair':g(mh),'cloth':g(mf)}
    base=L(p(names[0]))
    for k,m in M.items():
        m&=~((M['skin']&M['hair'])|(M['skin']&M['cloth'])) if False else m
        if m.sum()<500: print(t,view,k,'few',m.sum()); continue
        r0=base[m].mean(0); l0=lab(r0); out=[f'{names[0] or "on"} {r0.round().astype(int)}']
        for n in names[1:]:
            try: r=L(p(n))[m].mean(0)
            except Exception: continue
            l=lab(r); h=lambda q:np.degrees(np.arctan2(q[2],q[1])); hot=(L(p(n))[m].min(1)>240).mean()
            out.append(f'{n} {r.round().astype(int)} L{(l[0]/l0[0]-1)*100:+.0f}% hue{h(l)-h(l0):+.0f} chroma{(np.hypot(*l[1:])/np.hypot(*l0[1:])-1)*100:+.0f}% hot{hot*100:.1f}')
        print(t,view,k,m.sum(),' | '.join(out))
