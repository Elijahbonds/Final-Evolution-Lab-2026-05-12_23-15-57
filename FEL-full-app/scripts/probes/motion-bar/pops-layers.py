# lane/motion-3v3-3: WHICH LAYER MAKES IT? pops-layers.py <play.json.gz> <again.json> [pattern in bone or clip] : every hard pop still drawn in a replayed game (50 degrees and more
# in one frame), with how far the same bone turned in that frame in each layer: given (legs only: the clips, before the foot glide), glide (legs only, as recorded), before (the
# polish pass found it so), drawn. The frame either side too, the clip before it and how long ago it changed.
import base64,gzip,json,re,sys,numpy as np
P=json.load(gzip.open(sys.argv[1])); A=json.load(open(sys.argv[2])); pat=re.compile(sys.argv[3] if len(sys.argv)>3 else '.'); F,NB,NW,W,NQ=A['frames'],A['NB'],A['NW'],P['W'],P['NQ']; LEG=['LeftUpLeg','LeftLeg','LeftFoot','RightUpLeg','RightLeg','RightFoot']
D=np.frombuffer(base64.b64decode(P['D']),np.float32).reshape(-1,NB,W)[:F].astype(float); w=A['watch']
def turn(q): q=q/np.maximum(np.linalg.norm(q,axis=-1,keepdims=True),1e-9); return np.concatenate([np.zeros((1,)+q.shape[1:-1]),2*np.degrees(np.arccos(np.clip(np.abs((q[1:]*q[:-1]).sum(-1)),0,1)))])
T=lambda k: turn(np.frombuffer(base64.b64decode(A[k]),np.float32).reshape(F,NB,NW,4).astype(float))
given,glide=turn(D[:,:,14:38].reshape(F,NB,6,4)),turn(D[:,:,49+NQ*8:73+NQ*8].reshape(F,NB,6,4)); before,drawn=T('qb'),T('qd'); cl=np.array(A['clipId']).reshape(F,NB); past=np.array(A['past']).reshape(F,NB)>0; past=past|np.r_[past[:1],past[:-1]]; name=lambda i:A['names'][i] if i>=0 else '-'
root=np.r_[np.zeros((1,NB)),np.linalg.norm(np.diff(D[:,:,[0,2]],axis=0),axis=-1)]*60; hot=drawn>=50; hot[:400]=False; hot[past]=False; hot[:,:,:6]=False; n=0
for f,b,j in zip(*np.nonzero(hot)):
    c=name(cl[f,b])
    if not (pat.search(w[j]) or pat.search(c)): continue
    n+=1; k=f
    while k>0 and cl[k-1,b]==cl[f,b]: k-=1
    s=lambda t,x:'/'.join('%3.0f'%t[i,b,x] for i in range(f-1,min(F,f+2))); L=w[j] in LEG
    print(f"{A['ids'][b]:5} {f:4} {w[j]:13} {c[:28]:28} {f-k:3} in, after {name(cl[k-1,b])[:26]:26} {root[f,b]:4.1f} m/s", (f"given {s(given,LEG.index(w[j]))}  glide {s(glide,LEG.index(w[j]))}" if L else ''), f"before {s(before,j)}  drawn {s(drawn,j)}")
print(n,'pops')
