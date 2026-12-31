# lane/motion-3v3-3: hips-jump.py <play.json.gz ...> : every frame of a recorded game in which a body's hips change height over its root by more than 8 cm (or by 3 cm a
# frame for four frames running while it leaves the floor), with the clip, the root's height and the eight frames before.
import base64,gzip,json,sys,numpy as np
for p in sys.argv[1:]:
    P=json.load(gzip.open(p)); NB=len(P['ids']); D=np.frombuffer(base64.b64decode(P['D']),np.float32).reshape(-1,NB,P['W']); c=np.frombuffer(base64.b64decode(P['clip']),np.int16).reshape(-1,NB); nm=lambda i:P['names'][i] if i>=0 else '-'
    for b in range(NB):
        y,h=D[:,b,1],D[:,b,8]; dh=np.diff(h)
        for f in np.nonzero(np.abs(dh)>.08)[0]+1:
            if f<400: continue
            print(p.split('/')[-1][5:-8],P['ids'][b],f,f"{dh[f-1]*100:+.0f} cm",nm(c[f-1,b]),'>',nm(c[f,b]),'hips',(h[f-8:f+2]*100).round().astype(int),'root',(y[f-8:f+2]*100).round().astype(int))
