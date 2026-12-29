# pops.py <off.json> <on.json> [body ...]: hard pops (50 degrees in one frame) in the same recorded play, switch off beside on; frames over 400. By bone and clip.
import json,base64,sys,collections,numpy as np
A,B=[json.load(open(p)) for p in sys.argv[1:3]]; bodies=sys.argv[3:] or A['ids']; F,NB,NW=A['frames'],A['NB'],A['NW']; w=A['watch']; cl=np.array(A['clipId']).reshape(F,NB); K=A['K']
def T(d,k):
    q=np.frombuffer(base64.b64decode(d[k]),np.float32).reshape(F,NB,NW,4).astype(float); q=q/np.maximum(np.linalg.norm(q,axis=-1,keepdims=True),1e-9); return np.r_[np.zeros((1,NB,NW)),2*np.degrees(np.arccos(np.clip(np.abs((q[1:]*q[:-1]).sum(-1)),0,1)))]
dt=np.frombuffer(base64.b64decode(A['dt']),np.float32); t0=400; past=np.maximum(np.array(A['past']).reshape(F,NB),np.array(B['past']).reshape(F,NB))>0; past=past|np.r_[past[:1],past[:-1]]; mins=dt[t0:].sum()/60*(1-past[t0:].mean())
tr,to,tn=T(A,'qr'),T(A,'qd'),T(B,'qd'); 
for t in(tr,to,tn): t[past]=0
pa,pb=[np.frombuffer(base64.b64decode(d['pos']),np.float32).reshape(F,NB,K) for d in(A,B)]
bi=[A['ids'].index(b) for b in bodies]; tot=collections.Counter()
for j,b in enumerate(w):
    if j<6: continue
    n=[int((t[t0:,bi,j]>=50).sum()) for t in(tr,to,tn)]
    if any(n): print(f'{b:14}',*n); tot.update(dict(zip('ron',n)))
print('minutes %.2f x %d bodies; hard pops recorded %d, replay off %d, on %d; a body-minute: %.1f -> %.1f'%(mins,len(bi),tot['r'],tot['o'],tot['n'],tot['o']/mins/len(bi),tot['n']/mins/len(bi)))
C=collections.defaultdict(lambda:[0,0])
for i,t in enumerate((to,tn)):
    for f,b,j in zip(*np.nonzero(t[t0:][:,bi][:,:,6:]>=50)): C[A['names'][cl[f+t0,bi[b]]] if cl[f+t0,bi[b]]>=0 else '-'][i]+=1
print('by clip',sorted(C.items(),key=lambda x:-x[1][0])[:16])
an=np.linalg.norm(pa[t0:,:,4:10]-pb[t0:,:,4:10],axis=-1)*100*(~past[t0:]); print('feet moved by the switch: at most %.2f cm, 99.9%% under %.2f'%(an.max(),np.percentile(an,99.9)))
new=[(int(f+t0),A['ids'][bi[b]],w[j+6],round(to[f+t0,bi[b],j+6]),round(tn[f+t0,bi[b],j+6])) for f,b,j in zip(*np.nonzero((tn[t0:][:,bi][:,:,6:]>=50)&(to[t0:][:,bi][:,:,6:]<40)))]; print('new ones',new[:12])
