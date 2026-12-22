"""FEL mocap cleanup: DeepMotion BVH -> grounded, de-popped, foot-planted 60 fps clips. Metres, Y up."""
import numpy as np,re,sys
from scipy.signal import savgol_filter
from scipy.ndimage import grey_opening,gaussian_filter1d,binary_closing,label
G=9.81;FPS=60
# ---------- quaternion helpers (x,y,z,w)
def nz(q): return q/np.maximum(np.linalg.norm(q,axis=-1,keepdims=True),1e-9)
def mul(a,b):
    ax,ay,az,aw=np.moveaxis(a,-1,0);bx,by,bz,bw=np.moveaxis(b,-1,0)
    return np.stack([aw*bx+ax*bw+ay*bz-az*by,aw*by-ax*bz+ay*bw+az*bx,aw*bz+ax*by-ay*bx+az*bw,aw*bw-ax*bx-ay*by-az*bz],-1)
def inv(q): return q*np.array([-1,-1,-1,1.])
def rot(q,v):
    u=q[...,:3];t=2*np.cross(u,np.broadcast_to(v,u.shape));return v+q[...,3:]*t+np.cross(u,t)
def aa(ax,an):
    ax=ax/np.maximum(np.linalg.norm(ax,axis=-1,keepdims=True),1e-9);return np.concatenate([ax*np.sin(an/2)[...,None],np.cos(an/2)[...,None]],-1)
def between(a,b):
    a=a/np.linalg.norm(a,axis=-1,keepdims=True);b=b/np.linalg.norm(b,axis=-1,keepdims=True)
    return nz(np.concatenate([np.cross(a,b),(1+(a*b).sum(-1,keepdims=True))],-1))
def cont(q):
    q=q.copy();d=(q[1:]*q[:-1]).sum(-1);s=np.cumprod(np.where(d<0,-1.,1.),axis=0);q[1:]*=s[...,None];return q
def ang(a,b): return 2*np.arccos(np.clip(np.abs((a*b).sum(-1)),0,1))
def slerp(a,b,t):
    d=(a*b).sum(-1,keepdims=True);b=np.where(d<0,-b,b);d=np.clip(np.abs(d),0,1);th=np.arccos(d);s=np.sin(th);t=np.asarray(t)
    t=t[...,None] if t.ndim<a.ndim else t
    k=s>1e-4;w0=np.where(k,np.sin((1-t)*th)/np.where(k,s,1),1-t);w1=np.where(k,np.sin(t*th)/np.where(k,s,1),t);return nz(a*w0+b*w1)
# ---------- BVH
class Take: pass
def load(p):
    t=open(p,errors='replace').read();head,mot=t.split('MOTION',1);T=Take();T.head=head
    names=[];par=[];off=[];st=[];cur=-1
    for l in head.split('\n'):
        l=l.strip();m=re.match(r'(ROOT|JOINT) (\S+)',l)
        if m:names.append(m[2]);par.append(next((s for s in reversed(st) if s>=0),-1));off.append(None);cur=len(names)-1
        elif l.startswith('End'):cur=-2
        elif l=='{':st.append(cur)
        elif l=='}':st.pop()
        elif l.startswith('OFFSET') and st[-1]>=0 and off[st[-1]] is None:off[st[-1]]=[float(x) for x in l.split()[1:]]
    ls=mot.strip().split('\n');T.ft=float(ls[1].split(':')[1]);a=np.array([l.split() for l in ls[2:] if l.strip()],float)
    n=len(a);T.n=n;T.names=names;T.par=par;T.off=np.array(off)/100;T.root=a[:,:3]/100
    e=np.radians(a[:,3:].reshape(n,-1,3));ex=np.eye(3)
    T.q=cont(mul(mul(aa(ex[2],e[...,0]),aa(ex[0],e[...,1])),aa(ex[1],e[...,2])))
    return T
def fk(T,q,root):
    n=len(q);P=np.zeros((n,len(T.names),3));W=np.zeros((n,len(T.names),4))
    for j,p in enumerate(T.par):
        if p<0:P[:,j]=root;W[:,j]=q[:,j]
        else:W[:,j]=mul(W[:,p],q[:,j]);P[:,j]=P[:,p]+rot(W[:,p],T.off[j])
    return P,W
def write(path,T,q,root,fps=FPS):
    x,y,z,w=np.moveaxis(nz(q),-1,0)
    # R=Z X Y : R12=-sinZcosX etc.
    r01=2*(x*y-z*w);r11=1-2*(x*x+z*z);r21=2*(y*z+x*w);r20=2*(x*z-y*w);r22=1-2*(x*x+y*y)
    X=np.arcsin(np.clip(r21,-1,1));Z=np.arctan2(-r01,r11);Y=np.arctan2(-r20,r22)
    e=np.degrees(np.stack([np.unwrap(Z,axis=0),X,np.unwrap(Y,axis=0)],-1)).reshape(len(q),-1)
    a=np.concatenate([root*100,e],1)
    with open(path,'w') as f:
        f.write(T.head.rstrip()+f'\nMOTION\nFrames: {len(a)}\nFrame Time: {1/fps:.7f}\n');f.write('\n'.join(' '.join(f'{v:.3f}' for v in r) for r in a)+'\n')
MAIN='Hips Spine Spine1 Spine2 Neck Head LeftShoulder LeftArm LeftForeArm LeftHand RightShoulder RightArm RightForeArm RightHand LeftUpLeg LeftLeg LeftFoot LeftToeBase RightUpLeg RightLeg RightFoot RightToeBase'.split()
def ix(T,*a): return [T.names.index(x) for x in a]
# ---------- 1. pops and cuts, on the source frames
def cuts(T):
    """frames i where the pose teleports between i and i+1 and does not come back: an edit in the video"""
    P,_=fk(T,T.q,T.root*0);M=ix(T,*MAIN);v=np.linalg.norm(np.diff(P[:,M],axis=0),axis=-1).mean(1)/T.ft
    c=[]
    for i in np.where(v>4.2)[0]:
        lo=v[max(0,i-4):i];hi=v[i+1:i+5];ref=max(np.median(lo) if len(lo) else 0,np.median(hi) if len(hi) else 0,.5)
        if v[i]>3*ref: c.append(int(i))
    return c,v
def depop(q,ft,win=.17,thr=np.radians(22)):
    """one-to-few frame spikes: a frame far from the slerp of its surroundings while those agree with each other"""
    q=q.copy();n=len(q);bad=np.zeros(q.shape[:2],bool)
    for k in (1,2,3):
        if k*ft>win/2+1e-6 or n<=2*k+1:break
        a,b,m=q[:-2*k],q[2*k:],q[k:-k];mid=slerp(a,b,.5);d=ang(mid,m);ab=ang(a,b);bad[k:-k]|=(d>thr)&(d>1.3*ab)
    cnt=int(bad[:,:].any(1).sum())
    for j in np.where(bad.any(0))[0]:
        g=np.where(~bad[:,j])[0]
        for i in np.where(bad[:,j])[0]:
            r=np.searchsorted(g,i)
            if r==0:q[i,j]=q[g[0],j]
            elif r==len(g):q[i,j]=q[g[-1],j]
            else:q[i,j]=slerp(q[g[r-1],j],q[g[r],j],np.array((i-g[r-1])/(g[r]-g[r-1])))
    return cont(q),int(bad.sum()),cnt
def sg(x,sec,order=3):
    w=int(sec*FPS)|1;w=min(w,(len(x)-1)|1 if len(x)%2 else len(x)-1)
    return savgol_filter(x,w,order,axis=0,mode='interp') if w>order+1 else x
def smoothq(T,q,limb=.2,trunk=.27,fing=.45):
    q=cont(q);o=q.copy()
    for j,nm in enumerate(T.names):
        s=fing if re.search(r'Hand\w+\d',nm) else trunk if nm in('Hips','Spine','Spine1','Spine2','Neck','Head','LeftShoulder','RightShoulder') else limb
        o[:,j]=nz(sg(q[:,j],s))
    return o
# body points that may touch the floor: joint, radius over the floor when touching
PTS=[('LeftFoot',None),('RightFoot',None),('LeftToeBase',None),('RightToeBase',None),('LeftLeg',.055),('RightLeg',.055),('Hips',.11),('LeftHand',.03),('RightHand',.03),('LeftHandMiddle1',.02),('RightHandMiddle1',.02)]
def rest(T):
    q=np.zeros((1,len(T.names),4));q[...,3]=1;P,_=fk(T,q,np.zeros((1,3)));a,t=ix(T,'LeftFoot','LeftToeBase')
    toe=.022;return P[0,a,1]-P[0,t,1]+toe,toe,P[0]
def lows(T,P):
    an,to,_=rest(T);r=[an if 'Foot' in n else to if 'Toe' in n else R for n,R in PTS]
    return P[:,ix(T,*[n for n,_ in PTS]),1]-np.array(r)
MASS={'Spine1':.27,'Spine2':.16,'Head':.08,'Hips':.12,'LeftForeArm':.035,'RightForeArm':.035,'LeftHand':.018,'RightHand':.018,'LeftLeg':.11,'RightLeg':.11,'LeftFoot':.045,'RightFoot':.045}
def com(T,P): 
    m=np.array(list(MASS.values()));return (P[:,ix(T,*MASS)]*m[None,:,None]).sum(1)/m.sum()
def runs(m):
    l,k=label(m);return [(int(np.where(l==i)[0][0]),int(np.where(l==i)[0][-1])+1) for i in range(1,k+1)]
def flights(T,q,root,W=1.3):
    P,_=fk(T,q,root);lo=lows(T,P).min(1);W=int(W*FPS)
    pad=np.pad(lo,W,mode='reflect') if len(lo)>W else np.pad(lo,W,mode='edge');base=grey_opening(pad,W)[W:-W]
    up=lo-base;F=[]
    for a,b in runs(up>.055):
        while a>0 and up[a-1]>.018 and up[a-1]<up[a]+.004:a-=1
        while b<len(up) and up[b]>.018 and up[b]<up[b-1]+.004:b+=1
        if F and a-F[-1][1]<2:F[-1][1]=b
        else:F.append([a,b])
    O=[]
    for a,b in F:                                     # the solver eases in and out of a jump: take-off is where the feet really leave
        p=up[a:b].max()
        if p>.4:
            while b-a>30 and up[a]<.1*p:a+=1
            while b-a>30 and up[b-1]<.1*p:b-=1
        if (b-a)/FPS>.13:O.append((a,b))
    return O,up
# ---------- IK
def limb_ik(T,q,P,W,a,b,c,target):
    """move joint c to target by rotating a and b, bend plane kept, c's world rotation kept"""
    pa,pb,pc=P[:,a],P[:,b],P[:,c];l1=np.linalg.norm(T.off[b]);l2=np.linalg.norm(T.off[c])
    d=target-pa;D=np.clip(np.linalg.norm(d,axis=1),abs(l1-l2)+.01,(l1+l2)*.9985);dn=d/np.linalg.norm(d,axis=1)[:,None]
    o=(pc-pa);on=o/np.linalg.norm(o,axis=1)[:,None];r=between(on,dn);kb=rot(r,pb-pa);pole=kb-(kb*dn).sum(1)[:,None]*dn
    pole/=np.maximum(np.linalg.norm(pole,axis=1),1e-6)[:,None]
    ca=np.clip((l1*l1+D*D-l2*l2)/(2*l1*D),-1,1);nb=dn*(ca*l1)[:,None]+pole*(np.sqrt(1-ca*ca)*l1)[:,None]
    Wa=mul(between(pb-pa,nb),W[:,a]);Wb0=mul(mul(Wa,inv(W[:,a])),W[:,b])
    cur=rot(Wb0,T.off[c]);Wb=mul(between(cur,dn*D[:,None]-nb),Wb0);q=q.copy()
    q[:,a]=mul(inv(W[:,T.par[a]]),Wa);q[:,b]=mul(inv(Wa),Wb);q[:,c]=mul(inv(Wb),W[:,c]);return q
def ramp(n,segs,r):
    w=np.zeros(n);t=np.arange(n)
    for a,b in segs:
        x=np.minimum((t-a+r)/r,(b-1-t+r)/r);x=np.clip(x,0,1);w=np.maximum(w,x*x*(3-2*x))
    return w
def fill(segs,vals,n):
    """hold each anchor through its segment, glide between"""
    k=[];v=[]
    for (a,b),x in zip(segs,vals):k+=[a,b-1+1e-3];v+=[x,x]
    v=np.array(v);return np.stack([np.interp(np.arange(n),k,v[:,i]) for i in range(v.shape[1])],1)
# ---------- the pass
def metrics(T,q,root,F=None):
    P,_=fk(T,q,root);L=lows(T,P);lo=L.min(1);dt=1/FPS
    air=np.zeros(len(q),bool)
    for a,b in(F if F is not None else flights(T,q,root)[0]):air[a:b]=True
    g=~air;sk=[]
    for s in('Left','Right'):
        t=ix(T,s+'ToeBase')[0];v=np.linalg.norm(np.diff(P[:,t][:,[0,2]],axis=0),axis=1)/dt;o=lows(T,P)[:,[n for n,_ in PTS].index(s+'ToeBase')][1:]
        m=(o<.03)&g[1:];sk+=list(v[m])
    M=ix(T,*MAIN[1:]);rel=P[:,M]-P[:,:1];ac=np.linalg.norm(np.diff(rel,3,axis=0),axis=-1)/dt**3 if len(q)>4 else np.zeros(1)
    sp=np.linalg.norm(np.diff(rel,axis=0),axis=-1).max()/dt
    return dict(sink=round(float(max(0,-lo.min()))*100,1),float=round(float(np.percentile(lo[g],95) if g.any() else 0)*100,1),slide=round(float(np.median(sk) if sk else 0)*100,1),shake=round(float(np.median(ac)),0),pop=round(float(sp),1),jump=round(min(120,float(max([(b-a)/FPS for a,b in(F or [])],default=0))**2*G/8*100)))
def resample(T,i0,i1,speed=1.):
    src=np.arange(i0,i1+1)*T.ft;t=np.arange(0,(src[-1]-src[0])/speed+1e-6,1/FPS)*speed+src[0];x=np.clip((t-src[0])/T.ft,0,len(src)-1-1e-6);k=x.astype(int);f=x-k
    q=T.qc[i0:i1+1];r=T.rc[i0:i1+1];return cont(slerp(q[k],q[k+1],f[:,None])),r[k]*(1-f)[:,None]+r[k+1]*f[:,None]
def prep(T):
    T.cut,T.v=cuts(T);e=[0]+[c+1 for c in T.cut]+[T.n];T.qc=T.q.copy();T.pops=0
    for a,b in zip(e,e[1:]):
        if b-a>4:T.qc[a:b],k,_=depop(T.q[a:b],T.ft);T.pops+=k
    r=T.root.copy();v=np.linalg.norm(np.diff(r,axis=0),axis=1)/T.ft
    d=np.diff(r,axis=0);bad=v>11   # the body cannot move that fast: hold the neighbours' speed across the jump
    ok=np.where(~bad)[0]
    for i in range(3):d[bad,i]=np.interp(np.where(bad)[0],ok,d[ok,i])
    T.rc=np.concatenate([r[:1],r[:1]+np.cumsum(d,axis=0)]);T.rootfix=int(bad.sum())
def clean(T,t0,t1,opt={}):
    i0,i1=max(0,int(np.floor(t0/T.ft))),min(T.n-1,int(np.ceil(t1/T.ft)));mid=(i0+i1)/2;info={}
    for c in T.cut:                                   # keep the longest side free of an edit in the video
        if i0<=c<i1:
            if c-i0>i1-c-1:i1=c
            else:i0=c+1
    info['trim']=(round(i0*T.ft,2),round(i1*T.ft,2));sp=opt.get('speed',1.);dunk=opt.get('jump')
    P0=int((.9*sp if dunk else .45)/T.ft);j0,j1=i0,i1;lo=max([c+1 for c in T.cut if c<i0]+[0]);hi=min([c for c in T.cut if c>=i1]+[T.n-1])
    i0,i1=max(lo,i0-P0),min(hi,i1+P0);raw=None
    q,root=resample(T,i0,i1,sp);A,B=int(round((j0-i0)*T.ft/sp*FPS)),int(round((j1-i0)*T.ft/sp*FPS))+1;n=len(q)
    T2q,T2r=T.qc,T.rc;T.qc,T.rc=T.q,T.root;raw=resample(T,i0,i1,sp);T.qc,T.rc=T2q,T2r
    q=smoothq(T,q);root=sg(root,.27)
    F,up=flights(T,q,root)
    if opt.get('ground'):F=[]
    if 'maxair' in opt:F=[(a,b) for a,b in F if (b-a)/FPS<=opt['maxair']]
    if 'hang' in opt:F=[]
    # a flight cut off by the clip edge is no flight we can time
    F=[(a,b) for a,b in F if a>0 and b<n]
    if dunk:                                          # one jump per dunk clip: gather, air, landing
        mid=(A+B)/2;big=[f for f in F if f[1]-f[0]>.4*FPS and f[1]>A and f[0]<B]
        if big:
            f=max(big,key=lambda f:min(f[1],B)-max(f[0],A));A,B=max(0,min(A,f[0]-int(.3*FPS))),min(n,max(min(B,f[1]+int(.6*FPS)),f[1]+int(.35*FPS)))
            for a2,b2 in F:                           # do not run into the next jump, or start inside the last one
                if (a2,b2)!=tuple(f) and b2-a2>.3*FPS:
                    if a2>=f[1]:B=min(B,max(a2-2,f[1]+6))
                    elif b2<=f[0]:A=max(A,min(b2+2,f[0]-6))
        info['nojump']=not big
        if big and sp<1.55 and opt.get('it',0)<3 and (f[1]-f[0])/FPS>1.04:   # slow motion: nobody hangs that long
            o=dict(opt);o['it']=opt.get('it',0)+1;o['speed']=min(1.6,sp*(f[1]-f[0])/FPS/.98);return clean(T,t0,t1,o)
    if dunk:                                          # a body folded flat at either end is the tracker losing him, not the move
        Pt,_=fk(T,q,root);h,nk=ix(T,'Hips','Neck');u=Pt[:,nk]-Pt[:,h];tilt=np.degrees(np.arccos(np.clip(u[:,1]/np.linalg.norm(u,axis=1),-1,1)))
        f0,f1=(f[0],f[1]) if big else (int(mid),int(mid))
        w=np.where(tilt[A:f0]>58)[0];A=A+int(w[-1])+1 if len(w) and w[-1]<f0-A-4 else A
        w=np.where(tilt[f1:B]>62)[0];B=f1+max(8,int(w[0])) if len(w) else B
    info['speed']=sp
    slow=[(b-a)/FPS for a,b in F];info['air']=[round(x,2) for x in slow]
    q,root=solve(T,q,root,F,opt)
    # face +Z, start at the origin
    P,_=fk(T,q,root);l,r=ix(T,'LeftUpLeg','RightUpLeg');s=slice(A,min(B,A+int(.3*FPS)));h=(P[s,l]-P[s,r]).mean(0);yaw=np.arctan2(-h[2],h[0])
    y=aa(np.array([0,1.,0]),np.array(-yaw));q[:,0]=mul(np.broadcast_to(y,q[:,0].shape),q[:,0]);root=rot(np.broadcast_to(y,(n,4)),root-root[A]*[1,0,1])
    q,root=q[A:B],root[A:B];F=[(max(0,a-A),min(B-A,b-A)) for a,b in F if b>A and a<B]
    rq,rr=raw[0][A:B],raw[1][A:B];info.update(before=metrics(T,rq,rr-[0,np.median(lows(T,fk(T,rq,rr)[0]).min(1)),0]),after=metrics(T,q,root,F),rawfloat=round(float(np.median(lows(T,fk(T,rq,rr)[0]).min(1)))*100),F=F)
    return cont(q),root,(rq,rr),info
def solve(T,q,root,F,opt):
    n=len(q);dt=1/FPS;air=np.zeros(n,bool)
    for a,b in F:air[a:b]=True
    P,W=fk(T,q,root*[1,0,1]);y=-lows(T,P).min(1);C=com(T,P)-root*[1,0,1]
    grip=opt.get('grip')
    if 'hang' in opt:                                 # the rim holds the hands: hang the body from them
        a,b=opt['hang'];hands=(P[:,ix(T,'LeftHandMiddle1')[0]]+P[:,ix(T,'RightHandMiddle1')[0]])/2-root*[1,0,1]
        root=-hands;root=root+np.array([0,3.03,0]);return smoothq(T,q,.12,.2),sg(root,.2)
    # vertical: on the floor when grounded, a free-fall arc of the centre of mass when not
    yy=y.copy();g=np.where(~air)[0];yy=np.interp(np.arange(n),g,y[g]) if len(g) else y;ys=sg(yy,.13)
    Y=np.where(air,ys,ys)
    for a,b in F:
        ca,cb=ys[a-1]+C[a-1,1],ys[min(b,n-1)]+C[min(b,n-1),1];t=(np.arange(a,b)-(a-1))*dt;Tt=(b-a+1)*dt
        g_=min(G,8*1.2/Tt**2);arc=ca+(cb-ca)*t/Tt+.5*g_*t*(Tt-t);Y[a:b]=np.maximum(arc-C[a:b,1],y[a:b])
    root=root.copy();root[:,1]=Y;
    # horizontal: the planted foot is the truth, the root moves over it
    P,W=fk(T,q,root);v=np.gradient(root[:,[0,2]],dt,axis=0);num=np.zeros((n,2));den=np.zeros(n)
    for s in('Left','Right'):
        for J,o in((s+'ToeBase',rest(T)[1]),(s+'Foot',rest(T)[0])):
            j=ix(T,J)[0];h=P[:,j,1]-o;fv=np.gradient(P[:,j][:,[0,2]],dt,axis=0);sp=np.linalg.norm(fv,axis=1)
            w=np.clip(1-h/.045,0,1)*(~air)*np.clip((1.5-sp)/.7,0,1);num+=fv*w[:,None];den+=w
    k=np.clip(den/.6,0,1);cor=-(num/np.maximum(den,1e-6)[:,None])*k[:,None]
    if not opt.get('ride'):v=v+gaussian_filter1d(cor,2,axis=0)
    xz=np.cumsum(v*dt,axis=0);root[:,[0,2]]=xz-xz[0]
    for a,b in F:                                     # in the air the centre of mass travels in a straight line
        c=root[:,[0,2]]+C[:,[0,2]];a1,b1=a-1,min(b,n-1);u=((np.arange(a,b)-a1)/(b1-a1))[:,None];root[a:b,::2]=c[a1]*(1-u)+c[b1]*u-C[a:b,::2]
    if len(F):root=np.where(air[:,None],root,root)
    # feet: hold each plant still, never under the floor
    for it in range(2):
        P,W=fk(T,q,root);an,to,_=rest(T)
        for s in('Left','Right'):
            up,kn,ft,te=ix(T,s+'UpLeg',s+'Leg',s+'Foot',s+'ToeBase');h=np.minimum(P[:,te,1]-to,P[:,ft,1]-an)
            sp=np.linalg.norm(np.gradient(P[:,te][:,[0,2]],dt,axis=0),axis=1);m=(h<.05)&(sp<.75)&~air;m=binary_closing(np.pad(m,4),iterations=3)[4:-4]&~air
            seg=[]
            for a,b in runs(m):
                i=a
                while i<b:
                    k=i+1
                    while k<b and np.linalg.norm(P[k,te,[0,2]]-P[i:k,te][:,[0,2]].mean(0))<.055:k+=1
                    if k-i>=6:seg.append((i,k))
                    i=k
            tgt=P[:,ft].copy()
            if seg:
                w=ramp(n,seg,6)[:,None];anc=fill(seg,[P[a:b,te][:,[0,2]].mean(0) for a,b in seg],n);d=(anc-P[:,te][:,[0,2]])*w
                m2=np.linalg.norm(d,axis=1,keepdims=True);d*=np.minimum(1,.12/np.maximum(m2,1e-6));tgt[:,[0,2]]+=d;tgt[:,1]-=h*w[:,0]*np.clip(1-np.abs(h)/.09,0,1)
            tgt[:,1]+=np.maximum(0,-(np.minimum(P[:,te,1]-to,P[:,ft,1]-an)+(tgt[:,1]-P[:,ft,1])))
            q=limb_ik(T,q,P,W,up,kn,ft,tgt)
        if grip:
            P,W=fk(T,q,root);a,b,side=grip;L,R=ix(T,'LeftHand','RightHand');m=(P[:,L]+P[:,R])/2
            d=P[:,R]-P[:,L];d/=np.maximum(np.linalg.norm(d,axis=1),1e-6)[:,None];w=opt.get('gripw',1.)
            for s,sg_ in(('Left',-1),('Right',1)):
                P,W=fk(T,q,root);x=ix(T,s+'Arm',s+'ForeArm',s+'Hand');tg=m+d*sg_*a/2;q=limb_ik(T,q,P,W,*x,P[:,x[2]]*(1-w)+tg*w)
        q=smoothq(T,q,.12,.12,.12)
    P,_=fk(T,q,root);bad=-np.minimum(0,lows(T,P)[:,:4].min(1));root[:,1]+=gaussian_filter1d(bad,2)
    return q,root

def loopcut(T,q,root,pmin,pmax,K=.2,stay=True):
    """cut the best repeating cycle and close its seam"""
    P,_=fk(T,q,root*[0,1,0]);M=ix(T,*[m for m in MAIN]);X=P[:,M].reshape(len(q),-1);V=np.gradient(X,axis=0)*8;Z=np.concatenate([X,V],1);n=len(q);K=int(K*FPS);best=(9e9,0,0)
    for p in range(int(pmin*FPS),min(int(pmax*FPS),n-K-2)):
        d=np.sqrt(((Z[K:n-p]-Z[K+p:])**2).sum(1)/len(M));i=int(d.argmin());c=d[i]*(1+.02*(p/FPS))
        if c<best[0]:best=(c,i+K,i+K+p)
    c,a,b=best;i=np.arange(1,K+1);w=i/K;w=w*w*(3-2*w);o=cont(q[a:b+1]);r=root[a:b+1].copy()
    r[-K:]=r[-K:]*(1-w)[:,None]+(root[a-K+1:a+1]+(root[b]-root[a])*[1,0,1])*w[:,None];o[-K:]=slerp(o[-K:],q[a-K+1:a+1],w[:,None])
    if stay:r[:,[0,2]]-=np.linspace(0,1,len(r))[:,None]*(r[-1]-r[0])[[0,2]]
    r[:,[0,2]]-=r[0,[0,2]];return cont(o),r,round(float(c),3),(a/FPS,b/FPS)
