import numpy as np
from PIL import Image, ImageFilter
def quitar_verde(rgb, t0=20.0, t1=110.0):
    c=rgb.astype(np.float32)
    r,g,b=c[...,0],c[...,1],c[...,2]
    s=g-np.maximum(r,b)
    a=1-np.clip((s-t0)/(t1-t0),0,1)
    # quitar el verde que se mezcla en la orilla (fondo conocido 0,255,0)
    ae=np.maximum(a,1e-3)[...,None]
    G=np.array([0,255,0],np.float32)
    F=(c-(1-a)[...,None]*G)/ae
    F=np.clip(F,0,255)
    # verde que quede: no dejar que g pase a max(r,b) en piel/pelo
    F[...,1]=np.minimum(F[...,1],np.maximum(F[...,0],F[...,2])*0.98+2)
    A=Image.fromarray((a*255).astype(np.uint8)).filter(ImageFilter.MinFilter(3)).filter(ImageFilter.GaussianBlur(0.6))
    out=np.dstack([F.astype(np.uint8),np.asarray(A)])
    return Image.fromarray(out,'RGBA')
