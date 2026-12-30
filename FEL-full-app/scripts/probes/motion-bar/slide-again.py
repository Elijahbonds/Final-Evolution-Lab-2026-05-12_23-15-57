# slide.py <tag,tag..> <game..>: foot travel a frame, planted (within 3 cm of that foot's low fifth) p90, and every foot's biggest steps, per switch, same play
import json,base64,numpy as np,sys
P='/tmp/claude-0/s/588657014458/scratchpad/motion-bar/run/play/'; T=sys.argv[1].split(',')
for g in sys.argv[2:]:
    for t in T:
        A=json.load(open(P+f'again-{g}-{t}.json')); F,NB,K=A['frames'],A['NB'],A['K']; past=np.array(A['past']).reshape(F,NB)>0; pos=np.frombuffer(base64.b64decode(A['pos']),np.float32).reshape(F,NB,K); al=[];pl=[];me=[]
        for b in range(NB):
            for s in(4,7):
                p=pos[300:,b,s:s+3]; h=p[1:,1]; st=np.linalg.norm(np.diff(p[:,[0,2]],axis=0),axis=1)*100; ok=~(past[301:,b]|past[300:-1,b])&(st<100); lo=np.quantile(h[ok],.2); pd=ok&(h<lo+.03); al.append(st[ok]); pl.append(st[pd]); 
                if A['ids'][b]=='me': me.append(st[pd])
        al,pl,me=map(np.concatenate,(al,pl,me)); print(f'{g:16s}{t:5s} low foot p90 all {np.quantile(pl,.9):.2f} me {np.quantile(me,.9):.2f} cm | steps of 25 cm and more {int((al>25).sum())} | p99.9 {np.quantile(al,.999):.1f}')
