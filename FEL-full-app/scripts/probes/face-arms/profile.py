# face-arms: his and her profile on the middle line, from a body.npz the build leaves in its work folder:  python3 profile.py <body.npz>
# the profile on the middle line against ordinary head proportions. +z forward, mm ahead of the root of the nose
import sys,numpy as np
def run(f,say=True):
    d=np.load(f); P,C,W,F=d['p'],d['c'],d['W'],d['idx']; hd=np.abs(C[:,0])<.0025; o={}
    m=hd&(P[:,2]>.06)&(P[:,1]>1.47)
    # outermost skin at each height, on the middle line (the linings are behind it)
    ys=np.arange(P[m][:,1].min(),P[m][:,1].max(),.0015); L=[]
    for y in ys:
        q=np.flatnonzero(m&(np.abs(P[:,1]-y)<.0022)); 
        if len(q): L.append(q[P[q][:,2].argmax()])
    L=np.unique(L); L=L[np.argsort(P[L][:,1])]; z=P[L][:,2]*1000; y=P[L][:,1]*1000; c=C[L]*1000
    tip=np.argmax(np.where(c[:,1]>1568,z,0)); up=np.flatnonzero((y>y[tip]+15)&(y<y[tip]+60)); root=up[z[up].argmin()]; low=np.flatnonzero(y<y[tip]-4)
    if say:
        print(f); print('  y / ahead of nose root / C(y,z):',' | '.join(f'{a:.0f} {b-z[root]:+.1f} ({cc[1]:.0f},{cc[2]:.0f})' for a,b,cc in zip(y,z,c) if a<y[root]+25))
    return P,C,W
for f in sys.argv[1:]: run(f)
