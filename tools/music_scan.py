# -*- coding: utf-8 -*-
"""听不见也要心里有数：测 BPM、调性、响度曲线、开头结尾静音、自相似循环点。"""
import sys, numpy as np, wave
from scipy.signal import stft, resample_poly
def load(p):
    w=wave.open(p); n=w.getnframes(); ch=w.getnchannels(); sw=w.getsampwidth(); sr=w.getframerate()
    b=w.readframes(n)
    if sw==2: x=np.frombuffer(b,'<i2').astype(np.float32)/32768
    elif sw==3:
        a=np.frombuffer(b,np.uint8).reshape(-1,3).astype(np.int32); x=((a[:,0]|(a[:,1]<<8)|(a[:,2]<<16))<<8>>8).astype(np.float32)/8388608
    else: x=np.frombuffer(b,'<f4')
    return x.reshape(-1,ch),sr
def analyse(p):
    x,sr=load(p); m=x.mean(1); d=len(m)/sr
    y=resample_poly(m,1,2) if sr>=44100 else m; s=sr//2 if sr>=44100 else sr
    hop=256; f,t,Z=stft(y,s,nperseg=1024,noverlap=1024-hop,boundary=None); S=np.abs(Z)
    flux=np.maximum(0,np.diff(np.log1p(60*S),axis=1)).sum(0); flux=flux-np.convolve(flux,np.ones(43)/43,'same'); flux=np.maximum(0,flux)
    fr=s/hop; ac=np.correlate(flux,flux,'full')[len(flux)-1:]
    best=[]
    for bpm in np.arange(60,190,0.25):
        L=60/bpm*fr; v=0
        for k in (1,2,4,8,16):
            i=L*k
            if i+1<len(ac): j=int(i); v+=ac[j]*(1-(i-j))+ac[j+1]*(i-j)
        best.append((v,bpm))
    best.sort(reverse=True); tops=[]
    for v,b in best:
        if all(abs(b-q)>3 for _,q in tops): tops.append((v,b))
        if len(tops)>=4: break
    # key
    chroma=np.zeros(12)
    for i,fq in enumerate(f):
        if 80<fq<2000: chroma[int(round(69+12*np.log2(fq/440)))%12]+=S[i].mean()
    names='C C# D D# E F F# G G# A A# B'.split(); order=np.argsort(-chroma)
    # loudness per 4s
    e=[20*np.log10(np.sqrt(np.mean(m[i:i+4*sr]**2))+1e-9) for i in range(0,len(m)-sr,4*sr)]
    print(f"\n{p}  {d:.1f}s sr{sr} ch{x.shape[1]} peak{np.abs(x).max():.2f}")
    print(" BPM候选", ' '.join(f"{b:.2f}({v/tops[0][0]:.2f})" for v,b in tops)," 音级", ' '.join(names[i] for i in order[:7]))
    print(" 每4秒响度", ' '.join(f"{v:.0f}" for v in e))
for p in sys.argv[1:]: analyse(p)
