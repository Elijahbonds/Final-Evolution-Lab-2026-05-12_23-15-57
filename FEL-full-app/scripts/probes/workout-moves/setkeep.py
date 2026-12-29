"""Set what some loops keep, by hand after pick.sh:  setkeep.py feet:ex_a,ex_b old:ex_c =:ex_d   (`=` takes a loop off the list)"""
import re, sys, collections
p = 'lib/babylon/anim/authored/exerciseKeep.ts'; s = open(p).read(); d = {}
for parts, names in re.findall(r"\.\.\.of\(\[(.*?)\], '(.*?)'\)", s):
    for n in names.split(): d[n] = ','.join(re.findall(r"'(\w+)'", parts))
for a in sys.argv[1:]:
    v, ns = a.split(':')
    for n in ns.replace('ex_', '').split(','): d.pop(n, None); d.update({n: v} if v != '=' else {})
by = collections.defaultdict(list)
for n in sorted(d): by[d[n]].append(n)
rows = '\n'.join(f"  ...of([{', '.join(repr(x) for x in v.split(','))}], '{' '.join(ns)}')," for v, ns in sorted(by.items()))
i = s.index('export const KEEP:'); open(p, 'w').write(s[:i] + 'export const KEEP: Record<string, readonly KeepPart[]> = {\n' + rows + '\n};\n'); print(len(d), 'loops keep a part')
