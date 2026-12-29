import json,sys,collections
W=sys.argv[3].rstrip('/')+'/'   # the folder with <tag>.json and usage.json
d=json.load(open(W+sys.argv[1]+'.json')); u=json.load(open(W+'usage.json'))['use']
L={'footSlide':.04,'handSlide':.03,'sink':.04,'floatSec':.25,'prop':.05,'over':10,'flip':30,'jerk':20,'kick':.3}
def w(c):
    v=u.get(c); 
    return 0 if not v else 5*len(v['plans'])+5*len(v['screens'])+3*len(v['approved'])+.3*len(v['drafts'])
def m(c,k): 
    if k=='jerk': return max((x['jerk'] if x['jerkX']>2.5 else 0) for x in d[c].values())
    return max(x[k] for x in d[c].values())
bad=collections.defaultdict(list)
for c in d:
    for k,t in L.items():
        if m(c,k)>t: bad[k].append(c)
tot=len({c for v in bad.values() for c in v}); W_=sum(w(c) for c in d)
print('loops',len(d),'with a fault',tot,'seen-weight share', round(sum(w(c) for c in {c for v in bad.values() for c in v})/W_,2))
for k,v in bad.items():
    v.sort(key=lambda c:-w(c)*1)
    ex=sum(len(u[c]['approved'])+len(u[c]['drafts']) for c in v if c in u); ap=sum(len(u[c]['approved']) for c in v if c in u); pl=sum(1 for c in v if c in u and u[c]['plans'])
    b=max(v,key=lambda c:m(c,k))
    at=lambda c:(max(d[c].values(),key=lambda x:x[k]).get(k+'At') or '')
    print(f"\n{k}: {len(v)} loops, {ex} exercises ({ap} approved), {pl} loops in plans; worst {b} {m(b,k):.2f} {at(b)}\n   most seen:", ', '.join(f"{c[3:]} {m(c,k):.2f} {at(c)}" for c in v[:int(sys.argv[2]) if len(sys.argv)>2 else 22]))
