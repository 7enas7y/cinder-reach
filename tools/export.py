import numpy as np,pickle,re,json,subprocess,os,sys,cv2
OUT='/home/claude/bins';os.makedirs(OUT,exist_ok=True)
D='/home/claude/dl/';MP=D+'players/models/players/';BL=D+'res-buildables/models/buildables/'
def q2m(q):
    x,y,z,w=np.moveaxis(q,-1,0);return np.stack([np.stack([1-2*(y*y+z*z),2*(x*y-z*w),2*(x*z+y*w)],-1),np.stack([2*(x*y+z*w),1-2*(x*x+z*z),2*(y*z-x*w)],-1),np.stack([2*(x*z-y*w),2*(y*z+x*w),1-2*(x*x+y*y)],-1)],-2)
def qmul(a,b):
    ax,ay,az,aw=np.moveaxis(np.broadcast_arrays(a,b)[0],-1,0);bx,by,bz,bw=np.moveaxis(np.broadcast_arrays(a,b)[1],-1,0)
    return np.stack([aw*bx+ax*bw+ay*bz-az*by,aw*by-ax*bz+ay*bw+az*bx,aw*bz+ax*by-ay*bx+az*bw,aw*bw-ax*bx-ay*by-az*bz],-1)
C=np.array([[0,1,0],[0,0,1],[1,0,0]],float) # quake (fwd,left,up) -> (x=left,y=up,z=fwd)
Cq=np.array([-.5,-.5,-.5,.5])
assert np.allclose(q2m(Cq),C),q2m(Cq)
insect=lambda pairs:[(re.compile(p),r) for p,r in pairs]
CFG={
 'dretch':dict(src='level0',h=.95,tris=2300,anims=dict(idle='stand',run='run',walk='walk',atk='attack',atk2='attack2',pain='pain1'),reg=[('antenna',1)]+[(f'leg{i}',2+i) for i in range(6)],headZ=1),
 'mantis':dict(src='level1',h=1.75,tris=6500,anims=dict(idle='stand',run='run',walk='walk',atk='attack',atk2='attack2',pain='pain'),reg=[('neck|head|jaw|mandible',1),(r'(arm|claw).*\.L',2),(r'(arm|claw).*\.R',3),(r'leg_front.*L',4),(r'leg_front.*R',5),(r'leg_back.*L',6),(r'leg_back.*R',7)]),
 'marauder':dict(src='level2',h=1.6,tris=6500,anims=dict(idle='stand',run='run',walk='walk',atk='attack',atk2='attack2',pain='pain1',jump='jump'),reg=[('neck|head|jaw|tongue|eye',1),(r'(hand|claw).*L',2),(r'(hand|claw).*R',3),(r'leg_m.*L',4),(r'leg_m.*R',5),(r'leg_b.*L',6),(r'leg_b.*R',7)]),
 'dragoon':dict(src='level3',h=2.4,tris=7500,anims=dict(idle='stand',run='run',walk='walk',atk='attack',atk2='attack2',pain='pain',jump='pounce'),reg=[('head|jaw|mandible|tongue|eye',1),(r'(arm|claw).*L',2),(r'(arm|claw).*R',3),(r'leg_front.*L',4),(r'leg_front.*R',5),(r'leg_middle.*L',6),(r'leg_middle.*R',7),(r'leg_back.*L',8),(r'leg_back.*R',9)]),
 'tyrant':dict(src='level4',h=2.9,tris=8500,anims=dict(idle='stand',run='run',walk='walk',atk='attack',atk2='attack2',atk3='attack3',charge='charge',pain='pain1'),reg=[('neck|head|jaw',1),(r'(shoulder|forearm|claw|lilforearm|palm|finger).*l$|finger.*\.l$',2),(r'(shoulder|forearm|claw|lilforearm|palm|finger).*r$',3),(r'(leg|foot).front.l',4),(r'(leg|foot).front.r',5),(r'(leg|foot).back.l',6),(r'(leg|foot).back.r',7)]),
 'granger':dict(src='builder',h=1.7,tris=5500,anims=dict(idle='stand',run='run',walk='walk',atk='attack',atk2='attack2',pain='pain1'),reg=[('neck|head|jaw|eye',1),('arm.*L',2),('arm.*R',3),('mid_leg.*L',4),('mid_leg.*R',5),('back_leg.*L',6),('back_leg.*R',7)]),
 'bsuit':dict(src='human_bsuit',h=2.25,tris=8000,anims=dict(idle='idle',run='run',walk='walk',atk='attack',pain='pain',rifle='rifle_delta',saw='psaw_delta',taunt='gesture'),reg=[('neck|head|jaw',1),(r'(arm|hand|shoulder|finger|palm|thumb).*L',2),(r'(arm|hand|shoulder|finger|palm|thumb).*R',3),(r'(thigh|shin|foot|toe|knee|ankle).*L',4),(r'(thigh|shin|foot|toe|knee|ankle).*R',5)]),
 'human':dict(src='human_male',h=2.0,tris=8500,anims=dict(idle='idle',run='run',walk='walk',atk='attack',rifle='rifle_delta',prifle='prifle_delta',saw='psaw_delta',pain='land'),reg=[('neck|head|jaw|lip|eye',1),(r'(arm|hand|shoulder|finger|palm|thumb).*L',2),(r'(arm|hand|shoulder|finger|palm|thumb).*R',3),(r'(thigh|shin|foot|toe|knee|ankle).*L',4),(r'(thigh|shin|foot|toe|knee|ankle).*R',5)]),
 'flayed':dict(src='human_male',h=1.95,tris=5600,skip='armor|helmet',anims=dict(idle='idle',run='run',walk='walk',atk='attack',rifle='rifle_delta',pain='land'),reg='human'),
 'overmind':dict(src='overmind',b=1,h=5,tris=6500,anims=dict(idle='idle',atk='attack',pain='pain'),reg=[('head|hair|eye',1)]+[(r'^tent(\.%03d)?$'%i if i else '^tent$',2) for i in ()]),
 'corpse':dict(src='human_male',h=1.95,tris=900,skip='armor|helmet',static='die',reg='human'),'corpse2':dict(src='human_male',h=1.95,tris=1200,skip='helmet',static='death3',reg='human'),
 'v_saw':dict(src='psawv',s=.03,h=1,tris=4200,anims=dict(idle='idle',atk='fire')),'v_rifle':dict(src='prifle_v' if 0 else 'priflev',s=.03,h=1,tris=3400,anims=dict(idle='idle',atk='fire',raise_='raise',reload='reload')),'v_arms':dict(src='lgunv',s=.05,h=1,tris=2700,skip='lasgun|display',anims=dict(idle='idle',atk='fire')),
 'egg':dict(src='eggpod_low',b='eggpod',h=2.2,tris=1400,static=1),'hive':dict(src='hive_low',b='hive',h=1.6,tris=1500,static=1),'acidtube':dict(src='acid_tube_low',b='acid_tube',h=2.4,tris=1500,static=1),'spiker':dict(src='spiker_low',b='spiker',h=2,tris=1500,static=1),'trapper':dict(src='trapper_low',b='trapper',h=2,tris=1500,static=1),'booster':dict(src='booster_low',b='booster',h=1.5,tris=1300,static=1),'barricade':dict(src='barricade_low',b='barricade',h=3.4,tris=3000,static=1),
}
def run(name):
    c=CFG[name];d=pickle.load(open(c['src']+'.iqe.pkl','rb'));J=d['j'];n=len(J);reg=c.get('reg',[]);reg=CFG[reg]['reg'] if isinstance(reg,str) else reg
    ms=[m for m in d['meshes'] if not(c.get('skip') and re.search(c['skip'],m['name']))];mats=[]
    for m in ms:
        if m['mat'] not in mats:mats.append(m['mat'])
    allp=np.concatenate([m['p'] for m in ms]);s=c.get('s') or c['h']/(allp[:,2].max()-max(0,allp[:,2].min()))
    fold=[re.search(r'lip|eyelid',jn) is not None for jn,_ in J];par=[p for _,p in J]
    def tgt(j):
        while fold[j]:j=par[j]
        return j
    used=set();
    for m in ms:
        for b in m['b']:
            for j,w in b:
                if w>.01:used.add(tgt(j))
    for i,(jn,_) in enumerate(J):
        if jn in('tag_weapon',):used.add(i)
    keep=set()
    for j in used:
        while j>=0:keep.add(j);j=par[j]
    keep=sorted(keep);idx={j:i for i,j in enumerate(keep)}
    def reglab(j):
        while j>=0:
            for p,r in reg:
                if re.search(p,J[j][0]):return r
            j=par[j]
        return 0
    if name=='overmind':
        roots=[i for i,(a,p) in enumerate(J) if p==17 and a.startswith('tent')]
        def reglab(j):
            q=j
            while q>=0:
                if q in roots:return 2+roots.index(q)%8
                if re.search('head|hair|eye',J[q][0]):return 1
                q=par[q]
            return 0
    regs=[reglab(j) for j in keep]
    def conv(P): # (...,n,10) -> pos,quat with root change of basis
        t=P[...,:3].astype(float)*s;q=P[...,3:7].astype(float);q/=np.maximum(np.linalg.norm(q,axis=-1,keepdims=True),1e-9)
        t=t[...,keep,:].copy();q=q[...,keep,:].copy()
        for i,j in enumerate(keep):
            if par[j]<0:t[...,i,:]=t[...,i,:]@C.T;q[...,i,:]=qmul(Cq,q[...,i,:])
        return t,q
    sc=d['pose'][:,7:10] if d['pose'].shape[1]>7 else np.ones((n,3));
    if abs(sc-1).max()>.02:print(name,'joint scale',sc.min(),sc.max())
    V=[];groups=[];I=[];base=0
    for mi,mt in enumerate(mats):
        mm=[m for m in ms if m['mat']==mt];p=[];nn=[];t=[];ji=[];jw=[];rg=[];f=[];b0=0
        for m in mm:
            p.append((m['p']@C.T)*s);nn.append(m['n']@C.T);t.append(m['t'])
            for b in m['b']:
                acc={}
                for j,w in b:
                    acc[idx[tgt(j)] if tgt(j) in idx else 0]=acc.get(idx.get(tgt(j),0),0)+w
                bb=sorted(acc.items(),key=lambda x:-x[1])[:4] or [(0,1)];bb+=[(0,0)]*(4-len(bb));W=np.array([w for _,w in bb]);W=W/W.sum() if W.sum()>0 else np.array([1,0,0,0]);ji.append([j for j,_ in bb]);jw.append(W);rg.append(regs[bb[0][0]])
            f.append(m['f']+b0);b0+=len(m['p'])
        p=np.concatenate(p).astype(np.float32);nn=np.concatenate(nn).astype(np.float32);t=np.concatenate(t).astype(np.float32);f=np.concatenate(f).astype(np.uint32)
        # each triangle belongs to one region: take the majority region
        rg=np.array(rg,np.uint8);ji=np.array(ji,np.uint8);jw=np.array(jw)
        tot=sum(len(m['f']) for m in ms);want=int(c['tris']*len(f)/tot)
        fn=f'/tmp/{name}{mi}';json.dump(dict(v=len(p),i=f.size),open(fn+'.json','w'));open(fn+'.raw','wb').write(p.tobytes()+np.hstack([nn,t]).astype(np.float32).tobytes()+f.tobytes())
        print(subprocess.run(['node','simp.mjs',fn,str(want)],capture_output=True,text=True).stdout.strip());f=np.frombuffer(open(fn+'.out','rb').read(),np.uint32).reshape(-1,3)
        # compact
        u,inv=np.unique(f,return_inverse=True);f=inv.reshape(-1,3);p,nn,t,ji,jw,rg=p[u],nn[u],t[u],ji[u],jw[u],rg[u]
        a,b,cc=p[f[:,0]],p[f[:,1]],p[f[:,2]];fnn=np.cross(b-a,cc-a);flip=(fnn*nn[f].mean(1)).sum(1).mean()<0
        if flip:f=f[:,::-1]
        fr=np.sort(rg[f],1)[:,1];o=np.argsort(fr,kind='stable');f=f[o]
        groups.append(dict(start=sum(x.size for x in I),count=int(f.size),mat=mt.split('/')[-1]));I.append(f+base);base+=len(p);V.append((p,nn,t,ji,jw,rg))
    p,nn,t,ji,jw,rg=[np.concatenate([v[k] for v in V]) for k in range(6)];I=np.concatenate([x.reshape(-1) for x in I]).astype(np.uint16);assert len(p)<65536
    nn/=np.maximum(np.linalg.norm(nn,axis=1,keepdims=True),1e-6);w8=np.round(jw*255).astype(int);w8[:,0]+=255-w8.sum(1)
    out=[];hdr=dict(n=len(p),i=len(I),groups=groups);buf=b''
    def add(k,a):
        nonlocal buf
        buf+=b'\0'*(-len(buf)%4);hdr[k]=[len(buf),a.size];buf+=a.tobytes()
    bt,bq=conv(d['pose']) if len(d['pose']) else (None,None)
    if c.get('static'):
        # pose it with the first idle frame
        a=[a for a in d['an'] if a['name']==(c['static'] if isinstance(c['static'],str) else 'idle')][0]['fr'][-1 if isinstance(c['static'],str) else 0];
        def world(P):
            M=[None]*len(keep);tt,qq=conv(P);
            for i,j in enumerate(keep):
                m=np.eye(4);m[:3,:3]=q2m(qq[i]);m[:3,3]=tt[i]
                k=par[j];M[i]=m if k<0 else M[idx[k]]@m
            return np.array(M)
        S=world(a)@np.linalg.inv(world(d['pose']));vv=np.zeros_like(p);n2=np.zeros_like(nn)
        for k in range(4):
            S4=S[ji[:,k]];vv+=jw[:,k:k+1]*(np.einsum('nij,nj->ni',S4[:,:3,:3],p)+S4[:,:3,3]);n2+=jw[:,k:k+1]*np.einsum('nij,nj->ni',S4[:,:3,:3],nn)
        p=vv.astype(np.float32);nn=n2/np.maximum(np.linalg.norm(n2,axis=1,keepdims=True),1e-6)
    add('pos',p.astype(np.float32));add('nor',np.hstack([np.round(nn*127),np.zeros((len(nn),1))]).astype(np.int8));add('uv',t.astype(np.float32));add('idx',I)
    if not c.get('static'):
        add('ji',ji.astype(np.uint8));add('jw',w8.astype(np.uint8));add('rg',rg.astype(np.uint8))
        hdr['joints']=[J[j][0] for j in keep];hdr['par']=[idx[par[j]] if par[j]>=0 else -1 for j in keep];hdr['reg']=regs;hdr['h']=c['h'];add('bt',bt.astype(np.float32));add('bq',bq.astype(np.float32));hdr['an']={}
        for k,src in c['anims'].items():
            a=[a for a in d['an'] if a['name']==src][0];F=a['fr'];st=max(1,round(a['fps']/20));L=len(F)
            delta='delta' in src
            sel=[0] if delta else list(range(0,L,st if L/st>4 else max(1,L//6)));
            if k in('idle',) : sel=list(range(0,min(L,240),6))
            tt,qq=conv(F[sel])
            for i in range(1,len(qq)):
                neg=(qq[i]*qq[i-1]).sum(-1)<0;qq[i][neg]*=-1
            hdr['an'][k]=dict(f=len(sel),d=L/a['fps']);add('t_'+k,tt.astype(np.float32));add('q_'+k,np.round(qq*32767).astype(np.int16))
    h=json.dumps(hdr,separators=(',',':')).encode();h+=b' '*(-(len(h)+8)%4);open(f'{OUT}/{name}.bin','wb').write(b'CRM1'+np.uint32(len(h)).tobytes()+h+buf);print(name,'verts',len(p),'tris',len(I)//3,'joints',len(keep),'KB',(len(h)+len(buf))//1024,'regs',sorted(set(regs)))
if __name__=='__main__':
    for k in sys.argv[1:] or CFG:run(k)
