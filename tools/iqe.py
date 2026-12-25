import numpy as np, shlex, pickle, os, sys
def qnorm(q): return q/np.maximum(np.linalg.norm(q,axis=-1,keepdims=True),1e-9)
def load(path):
    J=[];P=[];meshes=[];an=[];cur=None;pose=None;fr=None
    for ln in open(path,errors='replace'):
        ln=ln.strip()
        if not ln or ln[0]=='#':continue
        k,_,r=ln.partition(' ')
        if k=='joint':
            s=shlex.split(r);J.append((s[0],int(s[1]) if len(s)>1 else -1))
        elif k=='pq':
            v=[float(x) for x in r.split()];v+= [1,1,1][len(v)-7:] if len(v)>=7 else []
            (fr if fr is not None else P).append(v[:10])
        elif k=='mesh': cur=dict(name=shlex.split(r)[0] if r else '',mat='',p=[],t=[],n=[],b=[],f=[]);meshes.append(cur)
        elif k=='material': cur['mat']=shlex.split(r)[0]
        elif k=='vp': cur['p'].append([float(x) for x in r.split()[:3]])
        elif k=='vt': cur['t'].append([float(x) for x in r.split()[:2]])
        elif k=='vn': cur['n'].append([float(x) for x in r.split()[:3]])
        elif k=='vb':
            v=r.split();cur['b'].append([(int(v[i]),float(v[i+1])) for i in range(0,len(v)-1,2)])
        elif k in('fm','fa'): cur['f'].append([int(x) for x in r.split()[:3]]+[k=='fa'])
        elif k=='animation': an.append(dict(name=shlex.split(r)[0],fps=24,loop=False,fr=[]));
        elif k=='framerate': an[-1]['fps']=float(r)
        elif k=='loop': an[-1]['loop']=True
        elif k=='frame': fr=[];an[-1]['fr'].append(fr)
        elif k in('pm','pa'): print('unsupported',k);sys.exit()
    base=0
    for m in meshes:
        for q in('p','t','n'):m[q]=np.array(m[q],np.float32)
        m['f']=np.array([[a-base,b-base,c-base] if ab else [a,b,c] for a,b,c,ab in m['f']],np.int32);base+=len(m['p'])
    for a in an:a['fr']=np.array(a['fr'],np.float32)
    return dict(j=J,pose=np.array(P,np.float32),meshes=meshes,an=an)
if __name__=='__main__':
    for f in sys.argv[1:]:
        o=os.path.basename(f)+'.pkl'
        if not os.path.exists(o): pickle.dump(load(f),open(o,'wb'))
        d=pickle.load(open(o,'rb'));allp=np.concatenate([m['p'] for m in d['meshes']])
        print('==',o,'joints',len(d['j']),'verts',len(allp),'tris',sum(len(m['f']) for m in d['meshes']),'poses',len(d['pose']),'min',allp.min(0).round(2),'max',allp.max(0).round(2))
        print('  meshes',[(m['name'],m['mat'].split('/')[-1],len(m['f'])) for m in d['meshes']][:24]);print('  anims',[(a['name'],len(a['fr']),a['fps']) for a in d['an']]);print('  joints',' '.join(f'{n}<{p}' for n,p in d['j']))
