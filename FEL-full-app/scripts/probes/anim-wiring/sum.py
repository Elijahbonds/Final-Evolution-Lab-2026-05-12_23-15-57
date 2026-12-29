import json,sys
for f in sys.argv[1:]:
    d=json.load(open(f)); print('\n##',d['mode'],d['secs'],'end',d.get('ended'),'refused',d['refused'],'missing',d['missing'],'stood',d['stoodIn'],'err',d['updErr'],{k[:200]:v for k,v in d['errors'].items() if not k.startswith('warn')} ,'silent',{k:(v['n'],list(v['answers'])[:3]) for k,v in d['silent'].items()})
    for r,x in d['roles'].items():
        print(' ',r,x['bodies'],'asked',x['asked']); print('    noClip',x['stuck'],'held',x['held'],'slide',x['slide'],'runStill',x['runStill'],'tpose',x['tpose'],'SUNK',x.get('sunk'),'cuts',{k:(v['n'],v['min']) for k,v in x['cuts'].items()})
        print('     pops',x['popFrames'], [(k,v['n'],v['deg'],v['bone']) for k,v in sorted(x['pops'].items(),key=lambda t:-t[1]['deg'])[:6]])
    for x in d.get('slides',[]):
        if x['t1']-x['t0']>0.08: print('  SLIDE',x['id'],x['clip'],x['t0'],x['t1'],'v',x['v'],x['from'],x['to'],x['said'])
