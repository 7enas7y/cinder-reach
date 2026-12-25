import numpy as np,struct,json
b=open('/home/claude/dl/res-weapons/models/weapons/rifle/tpweapon.md3','rb').read()
H=struct.unpack('<4si64s9i',b[:108]);nf,nt,ns=H[4],H[5],H[6];ot,os_=H[9],H[10];print(nf,nt,ns)
for i in range(nt):print('tag',b[ot+i*112:ot+i*112+64].split(b'\0')[0],struct.unpack('<12f',b[ot+i*112+64:ot+i*112+112]))
P=[];N=[];T=[];I=[];o=os_;base=0
for s in range(ns):
    h=struct.unpack('<4s64s10i',b[o:o+108]);nv,ntr=h[5],h[6];otr,osh,ost,oxy,oe=h[7:12];print(h[1].split(b'\0')[0],nv,ntr,b[o+osh:o+osh+64].split(b'\0')[0])
    I.append(np.frombuffer(b,np.int32,ntr*3,o+otr).reshape(-1,3)+base);T.append(np.frombuffer(b,np.float32,nv*2,o+ost).reshape(-1,2));v=np.frombuffer(b,np.int16,nv*4,o+oxy).reshape(-1,4);P.append(v[:,:3]/64.)
    e=v[:,3].astype(np.uint16);lat=(e>>8)*np.pi/128;lng=(e&255)*np.pi/128;N.append(np.stack([np.cos(lat)*np.sin(lng),np.sin(lat)*np.sin(lng),np.cos(lng)],1));base+=nv;o+=oe
P,N,T,I=map(np.concatenate,(P,N,T,I));C=np.array([[0,1,0],[0,0,1],[1,0,0]]);print(P.min(0),P.max(0));s=1.05/np.ptp(P,axis=0).max();p=(P@C.T*s).astype(np.float32);n=N@C.T;f=I
a,bb,c=p[f[:,0]],p[f[:,1]],p[f[:,2]]
if (np.cross(bb-a,c-a)*n[f].mean(1)).sum()<0:f=f[:,::-1]
buf=b'';hd=dict(n=len(p),i=f.size,groups=[dict(start=0,count=int(f.size),mat='rifle')])
for k,x in(('pos',p),('nor',np.hstack([np.round(n*127),np.zeros((len(n),1))]).astype(np.int8)),('uv',T.astype(np.float32)),('idx',f.reshape(-1).astype(np.uint16))):buf+=b'\0'*(-len(buf)%4);hd[k]=[len(buf),x.size];buf+=x.tobytes()
h=json.dumps(hd).encode();h+=b' '*(-(len(h)+8)%4);open('/home/claude/game/m/rifle.bin','wb').write(b'CRM1'+np.uint32(len(h)).tobytes()+h+buf);print(p.min(0),p.max(0))
