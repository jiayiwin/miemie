"""小游戏的素材：贴图、界面图、字体，压进 build/wx/pkg。各处的质量是照着整包不过 20 MB 定的，调高之前先看 build_wx.mjs 报的合计"""
import argparse,io,json,math
from pathlib import Path
import brotli,numpy as np
from PIL import Image
from fontTools.ttLib import TTFont
from fontTools.merge import Merger
from fonts import sign
R=Path(__file__).resolve().parents[1]; S=R/'public/data'; O=R/'build/wx/pkg'
def sv(i,p,**k):p.parent.mkdir(parents=True,exist_ok=True);i.save(p,**k)
def pr(a,b):
 m=float(np.mean((np.asarray(a,dtype=float)-np.asarray(b,dtype=float))**2));return 99 if not m else 10*math.log10(65025/m)
def props(c):
 M=json.loads((S/'props.json').read_text())
 src=[Image.open(S/f'tex{i}.webp').convert('RGBA') for i in range(4)]
 items=[]; originals={}
 for t in M['types']:
  p,x,y,z=t['tex']; n=min(z,c); originals[t['id']]=src[p].crop((x,y,x+z,y+z)); im=originals[t['id']]
  if n!=z: im=Image.merge('RGBA',(*im.convert('RGB').resize((n,n),Image.Resampling.LANCZOS).split(),im.getchannel('A').resize((n,n),Image.Resampling.LANCZOS)))
  t.pop('glow',None); items.append((t,im,n,z))
 items.sort(key=lambda item:item[2],reverse=True); pages=[]; placed=[]
 for t,im,n,z in items:
  added=False
  for page,rows in enumerate(pages):
   for row_index,(x,y,height) in enumerate(rows):
    if n<=height and x+n<=2048: placed.append((t,im,page,x,y,n,z)); rows[row_index]=(x+n,y,height); added=True; break
   if added: break
   height=sum(row[2] for row in rows)
   if height+n<=2048: rows.append((n,height,n)); placed.append((t,im,page,0,height,n,z)); added=True; break
  if not added: pages.append([(n,0,n)]); placed.append((t,im,len(pages)-1,0,0,n,z))
 bounds=[(0,0) for _ in pages]
 for t,im,page,x,y,n,z in placed: bounds[page]=(max(bounds[page][0],x+n),max(bounds[page][1],y+n))
 outs=[]
 for page,(w,h) in enumerate(bounds):
  w=math.ceil(w/16)*16; h=math.ceil(h/16)*16; colors=[np.asarray(im.convert('RGB')).reshape(-1,3) for _,im,p,_,_,_,_ in placed if p==page]
  canvas=Image.new('RGB',(w,h),tuple(np.mean(np.concatenate(colors),0).astype('uint8')))
  for t,im,p,x,y,n,z in placed:
   if p==page: canvas.paste(im.convert('RGB'),(x,y))
  outs.append(canvas)
 def save_colors(quality):
  for page,canvas in enumerate(outs): sv(canvas,O/f'tex{page}.jpg',quality=quality,subsampling=2,optimize=True,progressive=False)
 save_colors(80)
 glow_items=[item for item in items if np.asarray(item[1].getchannel('A')).min()<250]; glow_items.sort(key=lambda item:item[2]//2,reverse=True)
 glow_placed=[]; rows=[]
 for t,im,n,z in glow_items:
  size=math.ceil(n/2/8)*8; added=False
  for row_index,(x,y,height) in enumerate(rows):
   if size<=height and x+size<=2048: glow_placed.append((t,im,x,y,size)); rows[row_index]=(x+size,y,height); added=True; break
  if not added:
   height=sum(row[2] for row in rows)
   if height+size>2048: raise RuntimeError('glow page oversize')
   rows.append((size,height,size)); glow_placed.append((t,im,0,height,size))
 if glow_placed:
  w=math.ceil(max(x+size for _,_,x,y,size in glow_placed)/8)*8; h=math.ceil(max(y+size for _,_,x,y,size in glow_placed)/8)*8; glow=Image.new('L',(w,h),255)
  for t,im,x,y,size in glow_placed: glow.paste(im.getchannel('A').resize((size,size),Image.Resampling.LANCZOS),(x,y)); t['glow']=[x,y,size]
  sv(glow,O/'glow.jpg',quality=84,optimize=True,progressive=False); M['glowPage']=[w,h]
 else: M['glowPage']=[0,0]
 def overlaps(rectangles):
  return any(a[0]==b[0] and a[1]<b[1]+b[3] and b[1]<a[1]+a[3] and a[2]<b[2]+b[4] and b[2]<a[2]+a[4] for i,a in enumerate(rectangles) for b in rectangles[i+1:])
 color_rectangles=[(page,x,y,n,n) for _,_,page,x,y,n,_ in placed]
 assert not overlaps(color_rectangles) and all(x>=0 and y>=0 and x+n<=outs[page].width and y+n<=outs[page].height for _,_,page,x,y,n,_ in placed)
 glow_rectangles=[(0,x,y,size,size) for _,_,x,y,size in glow_placed]
 assert not overlaps(glow_rectangles) and all(x>=0 and y>=0 and x+size<=M['glowPage'][0] and y+size<=M['glowPage'][1] for _,_,x,y,size in glow_placed)
 assert sum('glow' in t for t in M['types'])==len(glow_items)
 for t,im,page,x,y,n,z in placed: t['tex']=[page,x,y,n]
 M['pages']=[[image.width,image.height] for image in outs]; (O/'props.json').write_text(json.dumps(M,ensure_ascii=False,separators=(',',':')))
 def measure():
  return [(pr(originals[t['id']].convert('RGB'),Image.open(O/f'tex{page}.jpg').crop((x,y,x+n,y+n)).resize((z,z),Image.Resampling.LANCZOS)),t['id']) for t,im,page,x,y,n,z in placed]
 values=measure(); average=sum(value for value,_ in values)/len(values)
 color_low=sorted(values)[:5]; glow_values=[]
 if glow_placed:
  saved_glow=Image.open(O/'glow.jpg')
  glow_values=[(pr(im.getchannel('A').resize((size,size),Image.Resampling.LANCZOS),saved_glow.crop((x,y,x+size,y+size))),t['id']) for t,im,x,y,size in glow_placed]
 glow_low=sorted(glow_values)[:5]; glow_average=sum(value for value,_ in glow_values)/len(glow_values) if glow_values else 0
 print(f"props color PSNR: average {average:.2f} dB, lowest {color_low[0][0]:.2f} dB ({','.join(x for _,x in color_low)})")
 print(f"props glow PSNR: average {glow_average:.2f} dB, lowest {glow_low[0][0]:.2f} dB ({','.join(x for _,x in glow_low)})" if glow_low else 'props glow PSNR: no glow items')
def env():
 for n,q,m,z in [('cloth',76,'RGB',1024),('brick',76,'RGB',0),('slab',76,'RGB',0),('snow',76,'RGB',0),('wool',82,'L',0)]:
  i=Image.open(S/f'{n}.webp').convert(m);i=i.resize((z,z),Image.Resampling.LANCZOS) if z else i;sv(i,O/f'{n}.jpg',quality=q,subsampling=2,optimize=True,progressive=False)
def hero():
 i=Image.open(S/'hero.webp').convert('RGBA');sv(i.convert('RGB'),O/'hero.jpg',quality=82,subsampling=2,optimize=True,progressive=False);sv(i.getchannel('A'),O/'hero.a.jpg',quality=82,optimize=True,progressive=False);sv(Image.open(S/'hero.n.webp').convert('RGB').resize((1024,512),Image.Resampling.LANCZOS),O/'hero.n.jpg',quality=85,subsampling=0,optimize=True,progressive=False)
def ui():
 for n in ['icons','logo','ui_art','ui_emb','ui_yarn']:
  a=np.asarray(Image.open(S/f'{n}.webp').convert('RGBA')).copy();a[a[...,3]<=3]=0;im=Image.fromarray(a);p=O/f'{n}.png';sv(im,p,optimize=True,compress_level=9);z=p.with_suffix('.q.png');b=a.copy();k=12 if n=='icons' else 8;b[...,:3]=np.minimum(255,((b[...,:3].astype('uint16')+k//2)//k)*k).astype('uint8');b[...,3]=(b[...,3].astype('uint16')+8)//17*17 if n=='icons' else b[...,3];sv(Image.fromarray(b),z,optimize=True,compress_level=9);print(f'  {n}: original {p.stat().st_size/1024:.1f} KB, quantized {z.stat().st_size/1024:.1f} KB');z.replace(p) if z.stat().st_size<p.stat().st_size*.85 else z.unlink()
 sv(Image.open(S/'ui_wool.webp').convert('L'),O/'ui_wool.jpg',quality=90,optimize=True,progressive=False)
 # 载入页的底：羊毛纹按 soft-light 叠在 #26336F 上。小游戏的画布没有混合模式，先烘好（wx/ui/wx.css 用）
 w=np.asarray(Image.open(S/'ui_wool.webp').convert('RGB'),np.float32)/255;b=np.array([0x26,0x33,0x6F],np.float32)/255;d=np.where(b<=.25,((16*b-12)*b+4)*b,np.sqrt(b));sv(Image.fromarray((np.where(w<=.5,b-(1-2*w)*b*(1-b),b+(2*w-1)*(d-b))*255+.5).astype(np.uint8)),O/'ui_load.jpg',quality=88,subsampling=0,optimize=True,progressive=False)
def more(w):
 """小游戏版的界面多出来的字（《健康游戏忠告》等），从文楷原字库里补"""
 import re; from fontTools import subset
 t=''.join(p.read_text(encoding='utf-8') for p in [*(R/'wx/ui').glob('*.ts'),R/'wx/main.ts']); t=re.sub(r'/\*.*?\*/|//[^\n]*','',t,flags=re.S); want={ord(c) for c in t if ord(c)>0x2e7f}-set(w.getBestCmap())
 if not want: return w
 D=R/'node_modules/lxgw-wenkai-webfont'; parts=[]
 for m in re.finditer(r'url\([\'"]?([^\)\'"]+regular[^\)\'"]*?\.woff2)[^;]*;[^}]*?unicode-range:([^;}]+)',(D/'lxgwwenkai-regular.css').read_text(encoding='utf-8')):
  rs=[(int(a,16),int(b or a,16)) for a,b in re.findall(r'U\+([0-9a-fA-F]+)(?:-([0-9a-fA-F]+))?',m[2])]; u={c for c in want if any(a<=c<=b for a,b in rs)}
  if not u: continue
  f=TTFont(D/m[1]); u&=set(f.getBestCmap())
  if not u: continue
  o=subset.Options(); o.layout_features=[]; o.name_IDs=[]; o.notdef_outline=True; o.hinting=False; o.glyph_names=False; o.drop_tables+=['GSUB','GPOS','GDEF','vhea','vmtx','VORG','BASE','DSIG','gasp','STAT']; x=subset.Subsetter(o); x.populate(unicodes=u); x.subset(f); f.flavor=None; p=R/f'build/_wk{len(parts)}.ttf'; f.save(p); parts.append(p); want-=u
 base=R/'build/_wk.ttf'; w.flavor=None; w.save(base); g=Merger(options=type('X',(),{'drop_tables':['GSUB','GPOS','GDEF']})()).merge([str(base),*map(str,parts)]); [p.unlink() for p in [base,*parts]]
 for k in ('ascent','descent','lineGap'): setattr(g['hhea'],k,getattr(w['hhea'],k))
 for k in ('sTypoAscender','sTypoDescender','sTypoLineGap','usWinAscent','usWinDescent'): setattr(g['OS/2'],k,getattr(w['OS/2'],k))
 print('文楷补字',len(g.getBestCmap())-len(w.getBestCmap()),'还缺',''.join(map(chr,sorted(want)))or'无'); return g
def font():
 op=type('X',(),{'drop_tables':['GSUB','GPOS','GDEF']})();k=Merger(options=op).merge([str(S/'kuaile.woff2'),str(S/'ui_kuaile2.woff2')]);w=more(TTFont(S/'wenkai.woff2'))
 for f,n,a,d in [(k,'BaangKuaiLe',880,-120),(w,'BaangWenKai',928,-256)]:
  for i,v in {1:n,2:'Regular',3:n+' Regular',4:n,6:n}.items():f['name'].setName(v,i,3,1,0x409);f['name'].setName(v,i,1,0,0)
  sign(f,n[5:].lower())
  if(f['hhea'].ascent,f['hhea'].descent)!=(a,d):raise RuntimeError('metrics')
  b=io.BytesIO();f.flavor=None;f.save(b);q=brotli.compress(b.getvalue(),quality=11,lgwin=24,mode=brotli.MODE_FONT);(O/(n[5:].lower()+'.ttf.br')).write_bytes(q);x=TTFont(io.BytesIO(brotli.decompress(q)))
  if not x['name'].getDebugName(1) or len(x.getBestCmap())!=len(f.getBestCmap()):raise RuntimeError('font self-check')
  for ch in '羊气冲天小未':
   g=x.getBestCmap().get(ord(ch));
   if not g or not (x['glyf'][g].numberOfContours!=0):raise RuntimeError('missing outline '+ch)
def share():
 """转发给朋友时的封面，5:4（wx/host.ts 的 CARD）"""
 sv(Image.open(R/'docs/wechat/share.png').convert('RGB').resize((640,512),Image.LANCZOS),O/'share.jpg',quality=82,optimize=True,progressive=False)
def main():
 ap=argparse.ArgumentParser();ap.add_argument('--cell',type=int,default=256);ap.add_argument('--only',default='props,env,hero,ui,font,share');a=ap.parse_args();O.mkdir(parents=True,exist_ok=True);fs={'props':lambda:props(a.cell),'env':env,'hero':hero,'ui':ui,'font':font,'share':share}
 for n in a.only.split(','):
  print('['+n+']');fs[n]()
 print('[sizes]');tot=0
 for p in sorted(O.iterdir()):
  if p.is_file():
   im=Image.open(p) if p.suffix.lower() in ('.jpg','.png') else None
   if im and max(im.size)>2048:raise RuntimeError('oversize '+str(p))
   print(f'  {p.name}: {p.stat().st_size/1024:.1f} KB');tot+=p.stat().st_size
 print(f'TOTAL: {tot/1024:.1f} KB')
if __name__=='__main__':main()