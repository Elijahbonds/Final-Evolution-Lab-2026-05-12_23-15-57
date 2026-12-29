import json,sys,glob
d={}
for f in sorted(glob.glob(sys.argv[1]+'-[0-9].json')): d.update(json.load(open(f)))
json.dump(d,open(sys.argv[1]+'.json','w')); print(len(d))
