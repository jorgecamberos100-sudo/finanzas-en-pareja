import sys, json, os, subprocess, numpy as np  # uso: python3 scripts/preparar-videos-pibbi.py public/pibbi/clips (videos de Muse en SRC)
sys.path.insert(0,os.path.dirname(os.path.abspath(__file__)))
from PIL import Image
from pibbi_llave import quitar_verde
SRC=os.environ.get('SRC','entrega-pibbi'); OUT=sys.argv[1] if len(sys.argv)>1 else '/tmp/clips'
LADO=int(os.environ.get('LADO','276')); FPS=float(os.environ.get('FPS','16')); Q=int(os.environ.get('Q','68'))
PLAN={
 'reposo':  dict(archivo='reposo-2', entrada=None, bucle=(0,189), vueltas=1, mezcla=14),
 'anotar':  dict(archivo='anotar-2', entrada=(0,44), bucle=(44,74), vueltas=2, mezcla=6),
 'cuentas': dict(archivo='cuentas-1', entrada=(0,54), bucle=(54,91), vueltas=2, mezcla=6),
 'leer':    dict(archivo='leer-2', entrada=(0,56), bucle=(56,86), vueltas=2, mezcla=6),
}
def cuadros(nombre):
    p=subprocess.run(['ffmpeg','-v','error','-i',f'{SRC}/{nombre}.mp4','-f','rawvideo','-pix_fmt','rgb24','-'],capture_output=True,check=True).stdout
    return np.frombuffer(p,np.uint8).reshape(-1,960,960,3)
def borde(h,w,m=110,lados_solo=False):
    y=np.arange(h)[:,None]; x=np.arange(w)[None,:]
    d=np.minimum(x,w-1-x)+0*y if lados_solo else np.minimum(np.minimum(x,w-1-x),np.minimum(y,h-1-y))
    t=np.clip(d/m,0,1); return t*t*(3-2*t)
os.makedirs(OUT,exist_ok=True)
keyed={}
SOLO=os.environ.get('SOLO')
if SOLO: PLAN={k:v for k,v in PLAN.items() if k in SOLO.split(',')}
for acc,p in PLAN.items():
    V=cuadros(p['archivo']); fr=[]
    usados=set()
    if p['entrada']: usados|=set(range(p['entrada'][0],p['entrada'][1]+1))
    usados|=set(range(p['bucle'][0],p['bucle'][1]+1))
    M=borde(960,960)
    k={}
    for i in sorted(usados):
        im=quitar_verde(V[i]); k[i]=np.asarray(im).copy()
    keyed[acc]=k
# recorte común
ys=[];xs=[]
for k in keyed.values():
    for a in k.values():
        m=(a[...,3]*M)>128
        yy=np.where(m.any(1))[0]; xx=np.where(m.any(0))[0]
        ys+= [yy[0],yy[-1]]; xs+=[xx[0],xx[-1]]
top,bot,izq,der=min(ys),max(ys),min(xs),max(xs)
lado=int(max(bot-top,der-izq)*1.04); cx=(izq+der)//2
x0=max(0,min(960-lado,cx-lado//2)); y1=min(960,bot+int(lado*0.02)); y0=max(0,y1-lado); lado=min(lado,960-x0,y1-y0)
print('recorte',x0,y0,lado)
from PIL import ImageFilter
DIST=int(os.environ.get('DIST','28'))
def suelto(im, Mb):
    a=np.asarray(im).copy(); al=a[...,3]
    m=al>40
    # cuerpo principal: se crece desde el centro del cuerpo dentro de lo visible
    h,w=m.shape; semilla=np.zeros_like(m); semilla[int(h*0.55),int(w*0.5)]=True
    if not m[int(h*0.55),int(w*0.5)]:
        a[...,3]=(al*ML).astype(np.uint8); return Image.fromarray(a,'RGBA')
    prev=None; cur=semilla
    while prev is None or (cur!=prev).any():
        prev=cur; cur=np.asarray(Image.fromarray(cur.astype(np.uint8)*255).filter(ImageFilter.MaxFilter(3)))>0; cur&=m
    if (m&~cur).sum()<4:
        a[...,3]=(al*ML).astype(np.uint8); return Image.fromarray(a,'RGBA')
    # la orilla del video solo desvanece lo que no es el cuerpo (libreta, tableta)
    peso=np.zeros(m.shape,np.float32); peso[cur]=1; cerca=cur
    for d in range(1,DIST+1):
        cerca=np.asarray(Image.fromarray(cerca.astype(np.uint8)*255).filter(ImageFilter.MaxFilter(3)))>0
        nuevo=cerca&(peso==0)&m; t=1-d/DIST; peso[nuevo]=t*t*(3-2*t)
    # ablandar la orilla del peso
    pe=np.asarray(Image.fromarray((peso*255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(1.2)))/255.0
    pe=pe*Mb
    pe=np.maximum(pe,cur.astype(np.float32))*ML
    a[...,3]=(al*pe).astype(np.uint8); return Image.fromarray(a,'RGBA')
ML=np.asarray(Image.fromarray((borde(960,960,lados_solo=True)*255).astype(np.uint8)).crop((x0,y0,x0+lado,y0+lado)).resize((LADO,LADO),Image.BILINEAR),np.float32)/255.0
MB=np.asarray(Image.fromarray((borde(960,960)*255).astype(np.uint8)).crop((x0,y0,x0+lado,y0+lado)).resize((LADO,LADO),Image.BILINEAR),np.float32)/255.0
def prep(a): return suelto(Image.fromarray(a,'RGBA').crop((x0,y0,x0+lado,y0+lado)).resize((LADO,LADO),Image.LANCZOS), MB)
def mezcla(a,b,w): return (a.astype(np.float32)*(1-w)+b.astype(np.float32)*w).astype(np.uint8)
man={}
for acc,p in PLAN.items():
    k=keyed[acc]; seq=[]
    b0,b1=p['bucle']; L=p['mezcla']
    bucle=[k[i] for i in range(b0,b1+1)]
    # cola que se funde hacia el primer cuadro del bucle
    for j in range(L):
        w=(j+1)/(L+1); bucle[-L+j]=mezcla(bucle[-L+j],k[b0],w)
    if p['entrada']:
        e0,e1=p['entrada']; ent=[k[i] for i in range(e0,e1)]
        seq=ent+bucle[:-1]*p['vueltas']+[k[b0]]+ent[::-1][:-1]+[k[e0]]
    else:
        seq=bucle[:-1]+[k[b0]]
    # 24 -> FPS
    n=int(round(len(seq)*FPS/24)); idx=[min(len(seq)-1,round(j*24/FPS)) for j in range(n)]
    imgs=[prep(seq[i]) for i in idx]
    ms=int(round(1000/FPS)); dest=f'{OUT}/{acc}-1.webp'
    imgs[0].save(dest,save_all=True,append_images=imgs[1:],duration=ms,loop=0,quality=Q,alpha_quality=int(os.environ.get('AQ','70')),method=6,lossless=False,minimize_size=True,allow_mixed=False)
    arr=[np.asarray(f,np.float32) for f in imgs]; d=[np.abs(f-arr[0]).mean() for f in arr]
    bases=[]; i=0
    while i<len(d):
        if d[i]<=14:
            j=i
            while j+1<len(d) and d[j+1]<=14: j+=1
            if (j-i+1)*ms>=300 or i==0: bases.append([i*ms,(j+1)*ms])
            i=j+1
        else: i+=1
    man[acc]=[{'src':f'/pibbi/clips/{acc}-1.webp','ms':ms*len(imgs),'bases':bases}]
    print(acc,len(imgs),'cuadros',ms*len(imgs),'ms',os.path.getsize(dest)//1024,'KB')
json.dump(man,open(f'{OUT}/clips.json','w'),indent=1)
