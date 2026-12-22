# slots: the owner's captures cut to fit the game's own move slots → lib/babylon/anim/authored/mocapOwner.ts (2026-12-22).
#   MOCAP_OUT=<cleaned folder, from clips.py> python3 slots.py > <repo>/lib/babylon/anim/authored/mocapOwner.ts
# Each slot keeps the length and the beats the mode is timed on (a pass, a contact, a release): `beats` maps a second of the capture to a
# second of the slot, eased between (PCHIP), and `pins` bring the hands to where the ball or the club has to be on a beat. There is no ball
# in a capture and one camera leaves the hands 0.3–0.7 m apart on it, so without the pins the ball would jump.
import json,os,sys;sys.path.insert(0,os.path.dirname(os.path.abspath(__file__)))
from clean import *
from scipy.interpolate import PchipInterpolator
OUT=os.environ['MOCAP_OUT'];MAN={m['slug']:m for m in json.load(open(OUT+'/manifest.json'))}
S=.82/.80
def swap(p):return {k:p[k] for k in p}
TWO=lambda x,y,z:{'Right':[x,y,z],'Left':[-x,y,z]}
END={'Right':[.16,2.03,.22]}
COURT=['venice_hub','city']
# turn: 'off' takes the body's own turn out (the mode turns it), 'keep' leaves it in
SLOTS=[
 dict(name='dunk_own_360_spin',rep='dunk_360_spin',src='A360',dur=.8,turn='off',air=1,beats=[(.34,0),(.60,.38),(.92,.72),(.96,.8)],pins=[(.38,.12,{'Right':[.12,1.16,.32],'Left':[-.14,1.16,.32]}),(.8,.16,END)],say='the 360: the ball pulled into the chest through the turn, up to the rim out of it'),
 dict(name='dunk_own_360_windmill',rep='dunk_360_windmill',src='AWM',dur=.9,turn='off',air=1,beats=[(.38,0),(.62,.30),(.98,.62),(1.22,.9)],pins=[(.9,.14,END)],say='the 360 windmill: the arm out, down behind the hip and over the top while the body turns'),
 dict(name='dunk_own_between_legs',rep='dunk_between_legs',src='ABTL',dur=.96,turn='off',air=1,beats=[(.48,0),(.58,.14),(.86,.5),(1.20,.96)],pins=[(.14,.12,TWO(.09,1.46,.34)),(.5,.14,{'Right':[.08,.80,.34],'Left':[-.08,.78,.34]}),(.96,.16,END)],say='between the legs: up in two hands, the left knee kicks through (thigh over level at the pass), under it to the right hand'),
 dict(name='dunk_own_double_eastbay',rep='dunk_double_eastbay',src='ADBL',dur=.95,turn='off',air=1,beats=[(.22,0),(.52,.30),(.76,.62),(1.08,.95)],pins=[(.30,.12,{'Right':[-.04,.86,.36],'Left':[-.12,.86,.36]}),(.62,.12,{'Left':[.04,.86,.36],'Right':[.12,.86,.36]}),(.95,.16,END)],say='the double: the left leg kicks for the first pass, the legs switch, the right leg kicks for the second'),
 dict(name='dunk_own_double_clutch',rep='dunk_double_clutch',src='ACL',dur=.7,turn='off',air=1,beats=[(.40,0),(.76,.32),(1.10,.7)],pins=[(0,.1,TWO(.15,1.80,.24)),(.32,.14,TWO(.14,.95,.38)),(.7,.14,END)],say='the double clutch: up in two hands, all the way down to the waist, back up'),
 dict(name='bball_own_dribble_idle',rep='bball_dribble_idle',src='ADRIB',dur=.9,turn='keep',loop=1,modes=COURT,beats=[(1.20,0),(2.20,.9)],pins=[],say='the side push-pull dribble, right hand: one bounce out, one back a cycle (the court ball bounces every 0.45 s)'),
 dict(name='bball_own_jumpshot',rep='jumpshot',src='AJS',dur=.9,turn='keep',modes=COURT,air=0,beats=[(.30,0),(.56,.30),(.92,.66),(1.16,.9)],pins=[],say='the jumper: set at the chest, the rise, the release at the top'),
 dict(name='bball_own_follow_through',rep='bball_follow_through',src='AJS',dur=.65,turn='keep',modes=COURT,beats=[(1.12,0),(1.85,.65)],pins=[],say='the follow-through, held'),
 dict(name='tennis_own_serve',rep='tennis_serve',src='ASV',dur=.9,turn='keep',beats=[(.12,0),(.68,.4),(1.0,.6),(1.38,.9)],pins=[(.6,.1,{'Right':[.15,1.95,.12]})],say='the serve: the left hand tosses, the right drops behind and goes over the top'),
 dict(name='tennis_own_swing',rep='tennis_swing',src='AFH',dur=.6,turn='keep',beats=[(.44,0),(.70,.18),(.88,.3),(1.16,.6)],pins=[(.3,.09,{'Right':[.36,1.08,.50]})],say='the forehand'),
 dict(name='volleyball_own_spike',rep='volleyball_spike',src='ASP',dur=.66,turn='keep',beats=[(.20,0),(.53,.24),(.69,.38),(1.0,.66)],pins=[(0,.1,{'Right':[.11,.97,.32],'Left':[-.11,.97,.32]}),(.38,.09,{'Right':[.21,1.97,.20]})],say='the spike: both arms up, the right cocked, the hit'),
 dict(name='golf_own_swing_full',rep='golf_swing_full',src='AGF',dur=.9,turn='keep',beats=[(.26,0),(.98,.35),(1.40,.55),(1.78,.9)],pins=[(0,.12,{'Right':[0,.87,.29],'Left':[0,.87,.29]}),(.55,.1,{'Right':[0,.85,.30],'Left':[0,.85,.30]})],grip=.03,say='the full golf swing'),
 dict(name='baseball_own_swing',rep='baseball_swing',src='ABB',dur=.55,turn='keep',off=22,beats=[(.36,0),(.50,.15),(.62,.3),(.88,.55)],pins=[(.3,.08,{'Left':[.10,1.15,.55],'Right':[.14,1.15,.52]})],grip=.05,say='the bat swing'),
]
SRC=json.load(open(os.path.join(os.path.dirname(os.path.abspath(__file__)),'slots-src.json')))
def ease(u):u=np.clip(u,0,1);return u*u*(3-2*u)
def build(s):
    m=MAN[SRC[s['src']]];T=load(f"{OUT}/{m['file']}");I=T.names.index;P,_=fk(T,T.q,T.root)
    bt=np.array(s['beats'],float);warp=PchipInterpolator(bt[:,1],bt[:,0]);fps=30 if not s.get('loop') else 20;n=max(2,round(s['dur']*fps)+1);t=np.linspace(0,s['dur'],n);src=np.clip(warp(t)*FPS,0,len(P)-1.001);k=src.astype(int);f=(src-k)[:,None,None]
    h=P[:,I('LeftUpLeg')]-P[:,I('RightUpLeg')];yaw=np.unwrap(np.arctan2(-h[:,2],h[:,0]))
    base=gaussian_filter1d(yaw,3) if s['turn']=='off' else np.full(len(P),np.median(yaw[int(bt[0,0]*60):int(bt[-1,0]*60)]) if s.get('loop') else yaw[int(bt[0,0]*60)]+np.radians(s.get('off',0)))
    c,q=np.cos(base)[:,None],np.sin(base)[:,None];D=P-P[:,:1];L=np.stack([-(D[...,0]*c-D[...,2]*q),D[...,1],D[...,0]*q+D[...,2]*c],-1)*S   # x to the body's right, as the rig reads it
    H=(P[:,0,1]-np.minimum(P[:,I('LeftFoot'),1],P[:,I('RightFoot'),1]))*S+.07-.96;ry=np.degrees(yaw-base)
    L=L[k]*(1-f)+L[k+1]*f;H=H[k]*(1-f[:,0,0])+H[k+1]*f[:,0,0];ry=ry[k]*(1-f[:,0,0])+ry[k+1]*f[:,0,0]
    G=lambda j:L[:,I(j)]
    hands={x:G(x+'Hand')+[0,.96,0] for x in('Left','Right')}
    for at,w,tg in s['pins']:
        a=ease(1-np.abs(t-at)/w)[:,None]
        for x,p in tg.items():hands[x]=hands[x]*(1-a)+np.array(p)*a
    if 'grip' in s:                                # both fists on one handle
        mid=(hands['Left']+hands['Right'])/2;d=hands['Right']-hands['Left'];ln=np.linalg.norm(d,axis=1)[:,None];d=d/np.maximum(ln,1e-6)*np.minimum(ln,s['grip']);hands={'Left':mid-d/2,'Right':mid+d/2}
    keys=[];R=lambda v:[round(float(x),2)+0. for x in v]
    for i in range(n):
        yr=np.radians(ry[i]);front=np.array([-np.sin(yr),0,np.cos(yr)]);nk=G('Neck')[i];pitch=np.degrees(np.arctan2(nk@front,nk[1]))
        sh=G('RightArm')[i]-G('LeftArm')[i];sy=np.degrees(np.arctan2(sh[2],sh[0]));sp=(sy-ry[i]+180)%360-180
        poles={}
        for x in('Left','Right'):
            a,e,w=G(x+'Arm')[i],G(x+'ForeArm')[i],G(x+'Hand')[i];v=e-(a+w)/2;l=np.linalg.norm(v)
            if l>.02:poles[x]=R(v/l)
        key={'t':round(float(t[i]),3),'bones':{'Hips':[0,round(float(np.clip(ry[i],-150,150))),0],'Spine':[round(float(np.clip(pitch,-60,60))),round(float(np.clip(sp,-40,40))),0]},'hands':{x:R(hands[x][i]) for x in('Left','Right')},'poles':poles,'feet':{x:R(G(x+'Foot')[i]+[0,.96,0]) for x in('Left','Right')},'hipsY':0 if s.get('air') else round(float(np.clip(H[i],-.45,.04)),2)}
        keys.append(key)
    if s.get('loop'):                              # the cycle closes on its first key
        a,z=keys[0],keys[-1]
        for j,kk in enumerate(keys[-6:]):
            u=(j+1)/6;mx=lambda p,o:[round(x+(y-x)*u,2) for x,y in zip(p,o)]
            kk['hands']={x:mx(kk['hands'][x],a['hands'][x]) for x in kk['hands']};kk['feet']={x:mx(kk['feet'][x],a['feet'][x]) for x in kk['feet']};kk['poles']={x:mx(kk['poles'][x],a['poles'][x]) for x in kk['poles'] if x in a['poles']}
            kk['bones']={b:[round(v) for v in mx(kk['bones'][b],a['bones'][b])] for b in kk['bones']};kk['hipsY']=round(kk['hipsY']+(a['hipsY']-kk['hipsY'])*u,2)
    return m,keys
js=lambda o:re.sub(r'"(\w+)":',r'\1: ',json.dumps(o,separators=(',',':')))
if __name__=='__main__':
    print('''// mocapOwner — the owner's own captures in the game's named move slots (2026-12-22, owner: "identify and appropriately place the dunks,
// dribbling etc."). GENERATED by scripts/mocap/cleanup/slots.py from the cleaned captures: edit that, not this file.
//
// Every clip here has the length and the beats of the slot it stands in for (the passes, the contact, the release), so no timing window,
// make chance or ball path moves. `modes` limits a clip to those modes; without it, it plays wherever its slot is asked for.
// anim/opponentMotion.ts puts them in front of the other captures. Knob `anim.ownerMoves` 0 = every slot as it was.
import type { Scene, Skeleton, AnimationGroup } from '@babylonjs/core';
import { buildPoseClip, type PoseKey } from '../poseClip';

export interface OwnerClip {
  name: string; replaces: string; duration: number; loop: boolean; modes?: readonly string[]; source: string; license: string; keys: PoseKey[];
}

export const OWNER_CLIPS: OwnerClip[] = [''')
    for s in SLOTS:
        m,keys=build(s);b=s['beats']
        print(f"  // {s['say']}\n  {{\n    name: '{s['name']}', replaces: '{s['rep']}', duration: {s['dur']}, loop: {'true' if s.get('loop') else 'false'},{' modes: '+json.dumps(s['modes']).replace(chr(34),chr(39))+',' if 'modes' in s else ''}\n    source: 'deepmotion:{m['take']}.bvh ({SRC[s['src']]} {b[0][0]:.2f}–{b[-1][0]:.2f}s)', license: \"owner's own DeepMotion capture\",\n    keys: [")
        for kk in keys:print('      '+js(kk)+',')
        print('    ],\n  },')
    print('''];

export function buildOwnerClip(scene: Scene, sk: Skeleton, clip: OwnerClip): AnimationGroup | null {
  return buildPoseClip(scene, sk, clip.name, clip.duration, clip.keys, { periodic: clip.loop });
}''')
