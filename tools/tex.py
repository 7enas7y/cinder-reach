import cv2,numpy as np,os
D='/home/claude/dl/';MP=D+'players/models/players/';BL=D+'res-buildables/models/buildables/';O='/home/claude/game/m/';os.makedirs(O,exist_ok=True)
def rd(f,g=0):
    i=cv2.imread(f,cv2.IMREAD_UNCHANGED)
    if i is None:return None
    if i.dtype!=np.uint8:i=(i/257).astype(np.uint8)
    if i.ndim==2:i=cv2.cvtColor(i,cv2.COLOR_GRAY2BGR)
    return i[...,:3]
def fit(i,s):return cv2.resize(i,(s,s),interpolation=cv2.INTER_AREA)
J=lambda q:[cv2.IMWRITE_JPEG_QUALITY,q,cv2.IMWRITE_JPEG_SAMPLING_FACTOR,cv2.IMWRITE_JPEG_SAMPLING_FACTOR_444]
def out(name,d,n,s,a=None,size=512,lo=.3,hi=.92,gam=1.,k=1.):
    c=fit(rd(d),size)
    cv2.imwrite(O+name+'.jpg',np.clip(c*k,0,255).astype(np.uint8),[cv2.IMWRITE_JPEG_QUALITY,84])
    N=rd(n) if n else None;N=fit(N,size) if N is not None else np.full((size,size,3),128,np.uint8)
    S=rd(s) if s else None
    if S is not None:
        g=fit(S,size).max(2).astype(float);g/=max(np.percentile(g,99),30);g=np.clip(g,0,1)**gam
    else:g=np.clip(fit(rd(d),size).mean(2)/200,0,1)
    r=np.clip((hi-(hi-lo)*g)*255,0,255).astype(np.uint8)
    # B=roughness, G=normal y, R=normal x
    cv2.imwrite(O+name+'_n.jpg',np.dstack([r,N[...,1],N[...,2]]),J(84))
    A=rd(a) if a else None
    if A is not None:
        cv2.imwrite(O+name+'_e.jpg',fit(A,256),[cv2.IMWRITE_JPEG_QUALITY,80]);print(name,'glow max',A.max())
def P(n,dirn,f,**k):b=MP+dirn+'/'+f;ex=[e for e in('.png','.jpg') if os.path.exists(b+e)][0];q=lambda t:next((b.replace(k.get('x','@@'),k.get('y',''))+t+e for e in('.png','.jpg') if os.path.exists(b.replace(k.get('x','@@'),k.get('y',''))+t+e)),None);out(n,b+ex,q('_n'),q('_s'),q('_a'),**{a:v for a,v in k.items() if a not in 'xy'})
P('dretch','level0','dretch',size=1024);P('mantis','level1','mantis',size=1024);P('level2_body','level2','level2_body',size=1024);P('level2_legs','level2','level2_legs',size=512);P('level3','level3','level3');P('level4b','level4','level4b',size=1024);P('level4h','level4','level4h',size=1024);P('skin','builder','granger',size=1024)
P('bsuit','human_bsuit','bsuit',size=1024,lo=.22,hi=.8);P('armor','human_male','armor',size=1024,lo=.22,hi=.8);P('body','human_male','base',lo=.4,size=1024);P('head','human_male','head',size=512,lo=.4);P('helmet','human_male','helmet',size=512,lo=.15,hi=.7)
for n,f,t,z in(('overmind','overmind','overmind',512),('eggpod','eggpod','eggpod',512),('hive','hive','hive',512),('acid_tube','acid_tube','acid_tube',512),('spiker','spiker','spiker',512),('trapper','trapper','trapper',512),('booster','booster','booster',512),('bbody','barricade','body',512),('tentacles','barricade','tentacles',512)):
    b=BL+f+'/'+t;d=b+'.png' if os.path.exists(b+'.png') else b+'_p.png';out(n,d,b+'_n.png',b+'_s.png',b+'_a.png' if os.path.exists(b+'_a.png') else None,size=z)
W=D+'res-weapons/models/weapons/rifle/rifle';out('rifle',W+'.png',W+'_n.png',W+'_s.png',size=512,lo=.2,hi=.7)
import glob
def T(n,f,**k):b=glob.glob(D+f+'_d.png')[0][:-6];q=lambda t:b+t if os.path.exists(b+t) else None;out('t_'+n,b+'_d.png',q('_n.png'),q('_s.png'),None,**k)
pk='tex-pk02/textures/*/';te='tex-tech/textures/*/'
T('sand',pk+'sand01',size=1024,lo=.6,hi=1);T('rock',pk+'rock01',size=1024,lo=.5,hi=1);T('dirt','tex-vega/textures/shared_vega_src/dirt01',size=1024,lo=.5,hi=1);T('snow','map-chasm/textures/chasm_custom/pk02_snow1',size=1024,lo=.45,hi=.95)
T('conc','tex-vega/textures/shared_vega_src/concrete01',lo=.5,hi=.95,size=512)
for n,f in(('f0',pk+'panels01c'),('f1',te+'floortile2'),('f3',te+'floortile1c'),('f4',pk+'floor02'),('w0',te+'trim4'),('w1',te+'wall1b'),('w3',te+'wall8b'),('w4',pk+'wall_big01a'),('metal',te+'metal1a')):T(n,f,size=512,lo=.25,hi=.85)

HB=MP+'human_hand/';out('legacy_hand',HB+'legacy_hand.png',None,None,size=1024,lo=.45,hi=.8);out('hand',HB+'hand.png',HB+'hand_n.png',HB+'hand_s.png',size=1024,lo=.4,hi=.85)
V=D+'res-weapons/models/weapons/'
out('zprifle',V+'prifle/zprifle.png',V+'prifle/zprifle_n.png',V+'prifle/zprifle_s.png',size=1024,lo=.2,hi=.75);out('misc',V+'prifle/misc.png',V+'prifle/misc_n.png',V+'prifle/misc_s.png',size=512,lo=.2,hi=.75);out('sight',V+'prifle/sight.png',V+'prifle/sight_n.png',V+'prifle/sight_s.png',size=512,lo=.2,hi=.75);out('lense',V+'prifle/lense.png',None,None,size=256,lo=.05,hi=.2)
out('psaw',V+'psaw/psaw_d.webp',V+'psaw/psaw_n.webp',V+'psaw/psaw_s.webp',size=1024,lo=.2,hi=.75)
for f in('eggpod.jpg','eggpod_e.jpg','eggpod_n.jpg','t_conc.jpg','t_conc_n.jpg','t_metal.jpg','t_metal_n.jpg'):os.remove(O+f)
