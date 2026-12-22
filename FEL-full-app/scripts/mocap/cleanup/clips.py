# clips: what to cut from each take, the per-clip options, names and loops; writes the cleaned .bvh files + manifest.json.
#   MOCAP_RAW=<folder of raw .bvh> MOCAP_OUT=<out folder> python3 clips.py     (needs numpy, scipy)
import os,sys;sys.path.insert(0,os.path.dirname(os.path.abspath(__file__)))
from clean import *;from labels import X;import glob,json,shutil,re
RAW=os.environ["MOCAP_RAW"];OUT=os.environ["MOCAP_OUT"]
def takes():return sorted(f for f in glob.glob(RAW+"/*.bvh") if "196_v2" not in f)
L=[]
for k,v in X.items():
    for i,s in enumerate(v[5]):L.append((k,i,s[0],s[1],s[2],s[3],v[0]))
D18=[1.1,9.1,10.6,17.1,21.5,24.3,31.4,33.9,43.6,49.0,52.3,54.0,57.8,59.8,61.7,65.1,67.5,70.2,75.9,81.9,85.4,88.6,91.9,94.6]
D02=[9.4,11.9,13.5,16.0,17.3,19.0,20.6,25.6,34.1,36.1,37.6,39.1,42.1,46.6]
for k,ts in(('My_Movie_18',D18),('IMG_0242',D02)):
    for i,x in enumerate(ts):L.append((k,100+i,x-.75,x+.75,'Dunk','extra','Dunks'))
OPT={('My_Movie_195',4):{'hang':(16.7,19)}}
JUMPY=re.compile('spike|spin jump|Board jump|pop-up|catch|Leap|Rep|hops|Jumps|Jump shot|bounces|Dunk or|One-hand jump|serve',re.I)
for k,i,a,b_,nm,c,g in L:
    if (k,i) in OPT:continue
    if re.search('dunk|attempt',nm,re.I) and g in('Dunks',) :OPT[k,i]={'jump':1}
    elif k in('IMG_0944','IMG_0945','IMG_0947','IMG_0948','IMG_0949','IMG_0950','IMG_2138','My_Movie_28') or not JUMPY.search(nm):OPT[k,i]={'maxair':.36} if re.search('juke|crossover|Approach|Run|take-off|walk|foot|QB|celebr',nm,re.I) else {'ground':1}

OPT['basketball_dunk__elijah',1]={'maxair':.8}
for i in(7,8,9):OPT['My_Movie_198',i]={'grip':(.11,0,0),'ground':1}
for i in(15,16):OPT['My_Movie_198',i]={'grip':(.10,0,0),'ground':1}

def run():
    tk={os.path.basename(f)[:-4]:f for f in takes()};R={};H=None
    for k,i,a,b,nm,c,g in L:
        if k not in tk:print('missing take',k);continue
        if H is None or H[0]!=k:t=load(tk[k]);prep(t);H=(k,t)
        q,r,raw,info=clean(H[1],a,b,OPT.get((k,i),{}));R[k,i]=(q,r,raw,info,nm,c,g)
    return R
R=run();T=load(takes()[0])
DROP={('My_Movie_18',7):'Tracking lost: the body folds up on itself in the air',('IMG_3964',0):'Tracking lost: the body folds over and never recovers',('My_Movie_156_v2',0):'Same video as My_Movie_156, solved worse',('My_Movie_91',4):'Title card, not a move',('My_Movie_91',5):'Title card, not a move',('My_Movie_91',6):'Title card, not a move'}
REN={('IMG_0940',0):'Low to max jump, on the spot, rep 1',('IMG_0940',1):'Low to max jump, on the spot, rep 2',('IMG_0940',2):'Low to max jump, on the spot, rep 3',('IMG_0941',0):'Low to max jump, moving, rep 1',('IMG_0941',1):'Low to max jump, moving, rep 2',('IMG_0941',2):'Low to max jump, moving, rep 3',('IMG_0944',0):'Right-arm press, one rep',('IMG_0944',1):'Right-arm press, set',('IMG_0945',0):'Left-arm press, one rep',('IMG_0945',1):'Left-arm press, set',('IMG_0947',0):'Rotation press and pull, one rep',('IMG_0947',1):'Rotation press and pull, set',('IMG_0948',0):'Lunge with trunk turn, one round',('IMG_0948',1):'Lunge with trunk turn, set',('IMG_0949',0):'Split squat, slow rep',('IMG_0949',1):'Split squat with front-foot lift',('IMG_0950',0):'Hip hinge, rep 1',('IMG_0950',1):'Hip hinge, rep 2',('IMG_2138',0):'Leg-swing hinge, one rep',('IMG_2138',1):'Leg-swing hinge, set',('IMG_2138',2):'Standing idle',('My_Movie_28',0):'Wall rock, one rep',('My_Movie_28',1):'Wall rock, set',('My_Movie_195',2):'Between-the-legs dunk, second angle',('761043b618ec4ab89ee6429e866c3e6a',1):'Right-hand dunk, sped up from slow motion'}
LOOP=[('IMG_0938',0,.4,1.,'Pogo hop loop'),('IMG_0938',1,.4,1.1,'Staggered pogo hop loop'),('IMG_0939',1,.5,1.2,'High pogo hop loop'),('IMG_0935',0,.35,.9,'Small bounce loop'),('IMG_0935',1,.4,1.6,'Arm swing loop'),('IMG_0944',1,1.2,3,'Right-arm press loop'),('IMG_0945',1,1.2,3,'Left-arm press loop'),('IMG_0947',1,1,2.5,'Rotation press loop'),('IMG_2138',1,1,2.2,'Leg-swing hinge loop'),('My_Movie_28',1,1.4,3.2,'Wall rock loop'),('My_Movie_196',0,.6,1.6,'Standing dribble loop'),('My_Movie_196',1,1.2,3.5,'Dribble with small steps loop'),('My_Movie_198',1,1,2.4,'Arms-out balance loop'),('My_Movie_198',2,1,3,'Low riding stance loop'),('IMG_2138',2,1.5,2.7,'Standing idle loop')]
GRP={'Dunks':'dunks','Jump shots and handles':'basketball','Sports moves':'sports','Training':'training','Unclear':'other'}
def slug(s):return re.sub(r'[^a-z0-9]+','_',s.lower()).strip('_')
shutil.rmtree(OUT,ignore_errors=True);cl=[];used={}
from names import NAMES
def add(key,q,r,name,conf,g,info,loop=False,seam=None):
    name,conf=NAMES.get((key[0],key[1],loop),(name,conf))
    s=slug(name);used[s]=used.get(s,0)+1;s=s if used[s]==1 else f'{s}_{used[s]}'
    if any(c['slug']==s for c in cl):s+='_b'
    d=f'{OUT}/bvh/{GRP[g]}';os.makedirs(d,exist_ok=True);write(f'{d}/{s}.bvh',T,q,r)
    a=info['after'];P,_=fk(T,q,r);l,rr=ix(T,'LeftUpLeg','RightUpLeg');h=P[:,l]-P[:,rr];y=np.unwrap(np.arctan2(-h[:,2],h[:,0]))
    cl.append(dict(slug=s,name=name,group=g,conf=conf,take=key[0],mv=key[1],src=info['trim'],dur=round((len(q)-1)/FPS,3),loop=loop,seam=seam,file=f'bvh/{GRP[g]}/{s}.bvh',speed=round(info['speed'],2),turn=round(float(np.degrees(y[-1]-y[0]))),jump=0 if loop else a['jump'],air=[[round(x/FPS,2),round(z/FPS,2)] for x,z in info['F']] if not loop else [],before=info['before'],after=a,rawfloat=info['rawfloat'],q=q,r=r,raw=None))
seq={}
for k,(q,r,raw,info,nm,c,g) in R.items():
    if k in DROP:continue
    if k[1]>=100:
        P,_=fk(T,q,r);H,LH,RH=ix(T,'Head','LeftHandMiddle1','RightHandMiddle1');f=max(info['F'],key=lambda f:f[1]-f[0]);s=slice(*f);a=P[s,RH,1]-P[s,H,1];b=P[s,LH,1]-P[s,H,1]
        nm='Two-hand dunk' if np.minimum(a,b).max()>.1 else 'Right-hand dunk' if a.max()>=b.max() else 'Left-hand dunk';c='likely'
    if re.search('Golf|Baseball',nm):         # cut the long wait before the move
        P,_=fk(T,q,r);J=ix(T,'LeftHand','RightHand','LeftFoot','RightFoot');v=(np.linalg.norm(np.diff(P[:,J]-P[:,:1],axis=0),axis=-1)*FPS).max(1);v=gaussian_filter1d(v,4)
        th=.35 if 'putt' in nm else .9;on=np.where(v>th)[0]
        if len(on):
            pk=int(v.argmax());a=pk                    # walk back from the fastest moment to where the body last stood still
            while a>0 and v[max(0,a-24):a+1].max()>th:a-=1
            a=max(0,a-int(.35*FPS));b=min(len(q),int(on[-1])+int(.6*FPS))
            if a>20 or len(q)-b>20:print('trim',nm,round(len(q)/60,1),'->',round((b-a)/60,1));q,r=q[a:b],r[a:b]-r[a]*[1,0,1];raw=(raw[0][a:b],raw[1][a:b]);info=dict(info,F=[(x-a,y-a) for x,y in info['F'] if x>a and y<b])
    add(k,q,r,REN.get(k,nm),c,g if g!='Unclear' else 'Unclear',info);cl[-1]['raw']=raw
for k,i,a,b,nm in LOOP:
    q,r=R[k,i][:2];o,rr,c,w=loopcut(T,q,r,a,b);add((k,i),o,rr,nm,R[k,i][5],R[k,i][6],R[k,i][3],True,c);print(nm,c,[round(x,2) for x in w])
from collections import Counter;print(len(cl),Counter(c['group'] for c in cl),Counter(re.sub(r'_\d+$','',c['slug']) for c in cl if c['group']=='Dunks'))
# independent check: read the written files back
w=[0,0];n=0
for c in cl:
    t=load(f"{OUT}/{c['file']}");P,_=fk(t,t.q,t.root);P2,_=fk(T,c['q'],c['r']);w[0]=max(w[0],np.abs(P-P2).max());m=metrics(t,t.q,t.root,[]);w[1]=max(w[1],m['sink'])
print('read-back error m',w[0],'worst sink cm',w[1])
S=.82/.80
for c in cl:
    c['id']=c['slug']
json.dump([{k:v for k,v in c.items() if k not in('q','r','raw','before','after','id')}|{'check':{'floor_sink_cm':c['after']['sink'],'shake_before':c['before']['shake'],'shake_after':c['after']['shake']}} for c in cl],open(OUT+'/manifest.json','w'),indent=1)

