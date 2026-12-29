# lane/skin-true: reads the logs of try.mjs. Lightness (CIE L) of each swatch as today, true and as a matte card in the same light; how far from the card, and the steps between neighbours.
import sys,json,re,numpy as np
def L(c):
    c=np.array(c)/255; c=np.where(c>.04045,((c+.055)/1.055)**2.4,c/12.92); y=c@[.2126,.7152,.0722]; return 116*(np.cbrt(y) if y>.008856 else 7.787*y+16/116)-16
pics=sys.argv[2] if sys.argv[1]=='--pics' else None
for f in sys.argv[3 if pics else 1:]:
    if pics:   # --pics <dir>: <log>'s portraits as <dir>/<log's name>-<swatch>-today|true.jpg
        import base64,os
        for m in re.finditer(r': (OWNPICS|KEEPS|PICS) (\{.*\}) \(waited',open(f).read()):
            for t,P in json.loads(m[2]).items():
                for k,d in zip({'OWNPICS':('own',),'KEEPS':('k3','k3far','k5','k5far','k7','k7far')}.get(m[1],('today','true','kept')),sum(P,[]) if m[1]=='KEEPS' else P): open(f"{pics}/{os.path.basename(f)[:-4]}-{t[1:]}-{k}.jpg",'wb').write(base64.b64decode(d))
        continue
    for m in re.finditer(r'own at [^:]*: SKIN (\{.*\}) \(waited',open(f).read()):
        R=json.loads(m[1]); print(f"\n{R['mode']} {R['tier']} {R['sex']}  {R['px']} px  grey card (picked 50) {L(R['grey']):.0f}  {R['mats']}")
        T=R['tones']; P=[L([int(t[i:i+2],16) for i in(1,3,5)]) for t in T]; V={k:[L(r[k]) for r in T.values()] for k in('card','today','true','kept','own')}
        print('  seen lightness, and how far from the card: today | true (paint and glow) | kept (and less light through the deeper skins) | own (that light in the skin\'s own colour)')
        for i,t in enumerate(T): print(f"  {t} picked {P[i]:3.0f} card {V['card'][i]:3.0f} | "+' | '.join(f"{V[k][i]:3.0f} ({V[k][i]-V['card'][i]:+3.0f})" for k in('today','true','kept','own'))+('' if T[t]['ready'] else ' NOT READY')+('  rgb '+' '.join(f'{k} {[round(x) for x in T[t][k]]}' for k in('card','today','own')) if len(sys.argv)<4 else ''))
        for k in V: s=-np.diff(V[k]); print(f"  {k:6s} steps {' '.join(f'{x:.1f}' for x in s)}  least {s.min():.1f} most {s.max():.1f}")
        for k,c in R['parts'].items(): print(f"  #241509 {k:22s} L {L(c):.1f} {c}")
