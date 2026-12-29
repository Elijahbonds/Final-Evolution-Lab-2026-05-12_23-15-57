# guide-again.py <tag,tag> <game..>: how near the free hand's wrist is to the ball in every held layup of the games replayed by play-again.mts
import json,base64,gzip,numpy as np,re,sys
P='/tmp/claude-0/s/588657014458/scratchpad/motion-bar/run/play/'; T=sys.argv[1].split(','); G=sys.argv[2:]; rx=re.compile('layup|finger_roll|floater|euro|reverse|hook|runner|scoop|mikan|up_and_under'); O={t:[] for t in T}
for g in G:
    r=json.load(gzip.open(P+f'play-{g}.json.gz')); 
    for t in T:
        A=json.load(open(P+f'again-{g}-{t}.json')); F,NB,K=A['frames'],A['NB'],A['K']; pos=np.frombuffer(base64.b64decode(A['pos']),np.float32).reshape(F,NB,K); cl=np.array(A['clipId']).reshape(F,NB); past=np.array(A['past']).reshape(F,NB)
        for b in range(NB):
            nm=r['still'][b]['names']; L,R=nm.index('LeftHand')+1,nm.index('RightHand')+1; h=pos[:,b,12].astype(int); f=400
            while f<F:
                if h[f] in(L,R) and rx.search(A['names'][cl[f,b]]) and not past[f,b]:
                    e=f
                    while e+1<F and h[e+1]==h[f] and rx.search(A['names'][cl[e+1,b]]): e+=1
                    d=pos[f:e+1,b,11 if h[f]==L else 10]; O[t].append((g,A['ids'][b],f,e-f+1,A['names'][cl[e,b]],d.min(),d[-1])); f=e+1
                f+=1
for i,x in enumerate(O[T[0]]): print(*x[:5],' '.join('%s nearest %.0f, at release %.0f cm'%(t,O[t][i][5]*100,O[t][i][6]*100) for t in T))
for t in T: d=np.array([[x[5],x[6]] for x in O[t]])*100; print(t,'holds',len(d),'nearest mean %.1f; at release mean %.1f, within 25 cm at release %.0f%%'%(d[:,0].mean(),d[:,1].mean(),(d[:,1]<25).mean()*100))
