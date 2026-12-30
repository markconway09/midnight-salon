// Cuts the pieces of the borders that reach behind the card (web/src/ui/deep.ts), the three slim borders and the falling feathers. Everything comes out of paintings and photographs the game already has:
// bones from Claesz's table and Van Gogh's skull, the wing of Asselijn's swan, Vermeer's cloud over Delft, Hokusai's Fuji and his great wave, Hiroshige's foxes, leaves from Caravaggio and Zurbarán,
// feathers from Dürer's Nemesis, and mouldings from the gilt frame. Shapes are only used as masks, and dyes only recolour what was there.
// Usage: node borders.mjs   Run looks.mjs first, because the garland borrows its leaves. Writes web/public/ui/deep/, and the slim borders, the feathers and the wind of The Starry Night to rim/, motes/, live/ and swatches/.
import fs from 'node:fs/promises';
import sharp from 'sharp';
const PUB = decodeURIComponent(new URL('../web/public/', import.meta.url).pathname.slice(1)), ui = PUB + 'ui/', OUT = ui + 'deep/';
await fs.mkdir(OUT, { recursive: true });

// ---- helpers --------------------------------------------------------------------------------------
const clamp=(x,a=0,b=1)=>Math.max(a,Math.min(b,x)), lum=(r,g,b)=>.3*r+.59*g+.11*b;
const cache=new Map();
async function art(id){ if(cache.has(id))return cache.get(id); const f=id.includes('/')?PUB+id:PUB+'art/'+id+'.webp'; const {data:d,info}=await sharp(f).removeAlpha().raw().toBuffer({resolveWithObject:true}); const o={d,w:info.width,h:info.height}; cache.set(id,o); return o; }
const hex=(c)=>[1,3,5].map(k=>parseInt(c.slice(k,k+2),16));
const ramp=(stops,push=1)=>{const s=stops.map(hex);return t=>{t=clamp(t)**push*(s.length-1);const k=Math.min(s.length-2,Math.floor(t));return s[k].map((v,i)=>v+(s[k+1][i]-v)*(t-k));}};
/** mask of an svg path in art coordinates */
async function mask(path,[x,y,w,h],blur=.6,inner=''){let s=sharp(Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="${x} ${y} ${w} ${h}"><rect x="${x}" y="${y}" width="${w}" height="${h}" fill="#000"/><path d="${path}" fill="#fff" ${inner}/></svg>`)).removeAlpha();if(blur)s=s.blur(Math.max(.3,blur));return s.extractChannel(0).raw().toBuffer();}
const poly=(pts)=>'M'+pts.map(p=>p.join(' ')).join('L')+'z';
/** smooth closed curve through points */
const smooth=(p)=>{let s=`M${p[0].join(' ')}`;const n=p.length;for(let i=0;i<n;i++){const a=p[(i-1+n)%n],b=p[i],c=p[(i+1)%n],d=p[(i+2)%n];s+=`C${b[0]+(c[0]-a[0])/6} ${b[1]+(c[1]-a[1])/6} ${c[0]-(d[0]-b[0])/6} ${c[1]-(d[1]-b[1])/6} ${c.join(' ')}`;}return s+'z';};
/** Lift: piece {w,h,d} from art. see(c,x,y) -> alpha multiplier; tone(c,x,y)->color */
async function lift(id,box,{path,blur=.6,see=()=>1,tone=c=>c,bg,deep=60}={}){
  const a=await art(id),[X,Y,w,h]=box,m=path?await mask(path,box,blur):null,d=Buffer.alloc(w*h*4),A=new Float32Array(w*h);
  const px=(x,y)=>{const o=(clamp(Y+y,0,a.h-1)*a.w+clamp(X+x,0,a.w-1))*3;return[a.d[o],a.d[o+1],a.d[o+2]]};
  for(let y=0;y<h;y++)for(let x=0;x<w;x++)A[y*w+x]=(m?m[y*w+x]/255:1)*clamp(see(px(x,y),x+X,y+Y));
  // eat background inwards from the edge of the cut
  if(bg){const dist=new Int16Array(w*h).fill(-1),q=[];for(let i=0;i<w*h;i++)if(A[i]<.5){dist[i]=0;q.push(i)}
    for(let k=0;k<q.length;k++){const i=q[k],x=i%w,y=(i/w)|0;if(dist[i]>=deep)continue;for(const[dx,dy]of[[1,0],[-1,0],[0,1],[0,-1]]){const nx=x+dx,ny=y+dy;if(nx<0||ny<0||nx>=w||ny>=h)continue;const j=ny*w+nx;if(dist[j]<0&&bg(px(nx,ny),nx+X,ny+Y)){dist[j]=dist[i]+1;q.push(j)}}}
    const B=Float32Array.from(dist,v=>v<0?1:0);
    for(let y=0;y<h;y++)for(let x=0;x<w;x++){let s=0,n=0;for(let j=-1;j<=1;j++)for(let i=-1;i<=1;i++){const nx=x+i,ny=y+j;if(nx<0||ny<0||nx>=w||ny>=h)continue;const f=i||j?1:3;s+=B[ny*w+nx]*f;n+=f}A[y*w+x]*=clamp((s/n-.25)*1.6);} }
  for(let y=0;y<h;y++)for(let x=0;x<w;x++){const i=y*w+x,c=tone(px(x,y),x+X,y+Y);for(let k=0;k<3;k++)d[i*4+k]=clamp(c[k],0,255);d[i*4+3]=255*clamp(A[i]);}
  return {w,h,d};
}
const pic=p=>sharp(p.d,{raw:{width:p.w,height:p.h,channels:4}});
const nums=async s=>{const{data:d,info}=await s.ensureAlpha().raw().toBuffer({resolveWithObject:true});return{w:info.width,h:info.height,d}};
const scale=async(p,w,h=Math.round(w*p.h/p.w))=>nums(pic(p).resize(w,h,{fit:'fill',kernel:'lanczos3'}));
async function trim(p,pad=1){let x0=p.w,x1=0,y0=p.h,y1=0;for(let y=0;y<p.h;y++)for(let x=0;x<p.w;x++)if(p.d[(y*p.w+x)*4+3]>10){x0=Math.min(x0,x);x1=Math.max(x1,x);y0=Math.min(y0,y);y1=Math.max(y1,y)}const l=Math.max(0,x0-pad),t=Math.max(0,y0-pad),r=Math.min(p.w,x1+pad+1),b=Math.min(p.h,y1+pad+1);return nums(sharp(await pic(p).png().toBuffer()).extract({left:l,top:t,width:r-l,height:b-t}));}
/** straight or bent row through the source: sample along an axis */
async function straighten(p,pts,half,R=2){// pts [x,y] in piece px; returns strip along +x
  const line=[];for(let i=0;i<pts.length-1;i++){const[a,b,c,d]=[i-1,i,i+1,i+2].map(k=>pts[clamp(k,0,pts.length-1)]);const n=40;for(let k=0;k<n;k++){const t=k/n;line.push([0,1].map(q=>.5*(2*b[q]+(c[q]-a[q])*t+(2*a[q]-5*b[q]+4*c[q]-d[q])*t*t+(3*b[q]-a[q]-3*c[q]+d[q])*t**3)));}}line.push(pts.at(-1));
  const far=[0];for(let i=1;i<line.length;i++)far.push(far[i-1]+Math.hypot(line[i][0]-line[i-1][0],line[i][1]-line[i-1][1]));
  const L=far.at(-1),w=Math.round(L*R),h=Math.round(half*2*R),d=Buffer.alloc(w*h*4);let j=0;
  const get=(x,y)=>{const a=Math.floor(x),b=Math.floor(y),u=x-a,v=y-b,o=[0,0,0,0];for(const[i,k,f]of[[a,b,(1-u)*(1-v)],[a+1,b,u*(1-v)],[a,b+1,(1-u)*v],[a+1,b+1,u*v]]){if(i<0||k<0||i>=p.w||k>=p.h)continue;const q=(k*p.w+i)*4,al=p.d[q+3]/255*f;o[0]+=p.d[q]*al;o[1]+=p.d[q+1]*al;o[2]+=p.d[q+2]*al;o[3]+=al}return o};
  for(let x=0;x<w;x++){const s=x/R;while(j<far.length-2&&far[j+1]<s)j++;const t=clamp((s-far[j])/(far[j+1]-far[j]||1)),P=[0,1].map(q=>line[j][q]+(line[j+1][q]-line[j][q])*t),a=line[Math.max(0,j-6)],b=line[Math.min(line.length-1,j+7)],n=Math.hypot(b[0]-a[0],b[1]-a[1])||1,nx=-(b[1]-a[1])/n,ny=(b[0]-a[0])/n;
    for(let y=0;y<h;y++){const v=y/R-half,o=get(P[0]+nx*v,P[1]+ny*v),i=(y*w+x)*4;if(o[3]>.003){for(let k=0;k<3;k++)d[i+k]=clamp(o[k]/o[3],0,255);d[i+3]=255*clamp(o[3])}}}
  return{w,h,d};}
const clear={r:0,g:0,b:0,alpha:0};
const save=(p,file,q=88)=>pic(p).webp({quality:q,alphaQuality:95}).toFile(file+'.webp');
/** Every piece that has been cut, for the ones that need another first. */
const cut=new Map(),keep=async(n,p,q)=>{cut.set(n,p);await save(p,OUT+n,q)};
/** Only needed for another piece. */
const hold=async(n,p)=>{cut.set(n,p)};

// ---- bones: Claesz
const ivory=ramp(['#1c120a','#5f4527','#b08e5c','#e6d2a4','#fffbe8'],.86), bone=(lo,hi)=>c=>ivory((lum(...c)-lo)/(hi-lo));
{ const C=2.0769, o=(p)=>p.map(([x,y])=>[170+x/C,315+y/C]);
  // half of the one that lies behind, with its knuckles. Turned over, the same half makes the other end.
  const half=smooth(o([[470,122],[510,110],[560,110],[596,106],[628,92],[652,80],[690,82],[718,90],[728,112],[722,136],[718,152],[722,168],[706,184],[680,191],[655,184],[628,178],[590,172],[550,162],[510,152],[470,146]]));
  const h=await lift('memento-mori',[390,345,140,70],{path:half,blur:.9,tone:bone(26,176)});
  const s=await straighten(h,[[7,34],[40,33],[80,38],[132,36]],30,3); // shaft at left, knuckles at right
  // both ends
  const cut=Math.round(s.w*.2), len=s.w-cut, W=len*2, H=s.h, d=Buffer.alloc(W*H*4);
  for(let y=0;y<H;y++)for(let x=0;x<len;x++){const a=(y*s.w+cut+x)*4;s.d.copy(d,(y*W+len+x)*4,a,a+4);const b=((H-1-y)*s.w+cut+x)*4;s.d.copy(d,(y*W+len-1-x)*4,b,b+4);}
  // the seam: blend a few columns
  const p={w:W,h:H,d}; for(let y=0;y<H;y++)for(let k=0;k<26;k++){const t=.5+.5*k/26,i=(y*W+len+k)*4,j=(y*W+len-1-k)*4;for(let c=0;c<4;c++){const u=d[i+c],v=d[j+c];d[i+c]=u*t+v*(1-t);d[j+c]=v*t+u*(1-t);}}
  await keep('bone-a',await trim(p),90);
  const front=smooth(o([[96,160],[101,132],[122,117],[152,114],[176,127],[192,142],[222,136],[262,124],[322,106],[382,84],[442,67],[502,54],[562,47],[622,42],[690,41],[724,46],[730,58],[712,68],[664,70],[604,79],[544,88],[484,104],[430,121],[380,139],[320,151],[262,163],[220,172],[192,168],[178,182],[150,193],[122,203],[100,199],[94,180]]));
  const f=await lift('memento-mori',[205,325,330,100],{path:front,blur:.9,tone:bone(26,170)});
  await keep('bone-b',await trim(await straighten(f,[[9,66],[60,66],[120,50],[190,24],[250,14],[316,18]],24,2)),90);
}
// ---- Van Gogh's skull
{ const k=470/540, o=p=>p.map(([x,y])=>[40+x*k,60+y*k]);
  const path=smooth(o([[48,170],[62,130],[100,95],[150,72],[215,60],[290,56],[350,68],[405,95],[445,135],[470,180],[484,225],[486,275],[478,325],[462,350],[465,400],[455,430],[440,445],[425,480],[418,520],[385,540],[340,532],[300,505],[262,480],[225,474],[212,440],[205,405],[180,412],[140,405],[118,370],[95,330],[70,300],[56,260],[46,215]]));
  const s=await lift('smoking-skull',[60,90,410,460],{path,blur:1.6,tone:(c,x,y)=>ivory((lum(...c)-12)/212)});
  await keep('skull',await scale(await trim(s),330),90);
}
// ---- swan's wing
{ const C=810/330,o=p=>p.map(([x,y])=>[x/C,200+y/C]);
  const path=poly(o([[0,165],[60,118],[130,88],[200,68],[250,53],[300,45],[400,38],[480,43],[530,46],[600,38],[700,43],[760,58],[830,95],[900,160],[900,480],[770,500],[738,492],[720,512],[706,565],[684,600],[640,626],[600,630],[568,632],[545,612],[520,604],[508,582],[474,568],[458,532],[418,512],[396,470],[388,420],[364,386],[344,360],[312,356],[290,372],[240,378],[200,384],[160,388],[130,400],[104,392],[70,414],[30,420],[0,455]]));
  const w=await lift('threatened-swan',[0,210,360,260],{path,blur:.8,bg:c=>c[2]>c[0]-6&&lum(...c)<150,deep:14,tone:(c)=>{const l=clamp((lum(...c)-52)/176),k=ramp(['#5c5664','#a59f9f','#e9e2d6','#fffdf6'],.8)(l);return k.map((v,i)=>v*.72+clamp(c[i]*1.22+18,0,255)*.28)}});
  
  // The painting ends before the wing does: its last feathers are drawn together to a tip.
  const X=70,W=w.w-60+X,H=w.h+70,d=Buffer.alloc(W*H*4),a=(x,y)=>w.d[(y*w.w+x)*4+3]/255,top=[],bot=[];
  for(let x=0;x<w.w;x++){let t0=0;while(t0<w.h-1&&a(x,t0)<.5)t0++;let b0=w.h-1;while(b0>0&&a(x,b0)<.5)b0--;top.push(t0);bot.push(b0)}
  const J=120,get=(x,y)=>{const i=Math.floor(x),j=Math.floor(y),u=x-i,v=y-j,o=[0,0,0,0];for(const[p,q,f]of[[i,j,(1-u)*(1-v)],[i+1,j,u*(1-v)],[i,j+1,(1-u)*v],[i+1,j+1,u*v]]){if(p<0||q<0||p>=w.w||q>=w.h)continue;const k=(q*w.w+p)*4,al=w.d[k+3]/255*f;for(let c=0;c<3;c++)o[c]+=w.d[k+c]*al;o[3]+=al}return o};
  for(let ox=0;ox<W;ox++){const x=ox-X;for(let y=0;y<H;y++){let sx=x,sy=y;if(x<J){const t=(x+X)/(J+X);sx=J*t**1.05;const i=clamp(Math.round(sx),0,w.w-1),T=top[i],B=bot[i],T2=top[J]+(top[0]-top[J])*(1-t)**1.7*2.1,Hh=(B-T)*Math.min(1,1.02*Math.sin(Math.PI/2*t**.62))**1.1;if(Hh<2)continue;const v=(y-T2)/Hh;if(v<-.05||v>1.05)continue;sy=T+v*(B-T)}
    const o=get(sx,sy);if(o[3]>.004){const k=(y*W+ox)*4;for(let c=0;c<3;c++)d[k+c]=o[c]/o[3];d[k+3]=255*clamp(o[3])}}}
  await keep('wing',await trim({w:W,h:H,d}),90);
}
// ---- Vermeer's cloud, darkened
{ const box=[100,20,860,250], C=810/860,o=p=>p.map(([x,y])=>[100+x/C,y/C]);
  const path=smooth(o([[25,150],[60,110],[120,85],[190,78],[240,100],[285,80],[320,45],[380,28],[450,35],[500,55],[560,72],[640,78],[676,90],[668,125],[720,130],[735,165],[790,165],[806,185],[790,215],[730,225],[640,228],[540,236],[420,232],[330,232],[270,222],[190,240],[110,240],[100,215],[70,190],[30,170]]));
  const dark=ramp(['#232833','#4a5363','#8b95a5','#cfd6de','#f7f9fb'],1.12);
  const c=await lift('room.quiet-town',box,{path,blur:9,see:(c)=>clamp((c[0]-c[2]+52)/34),tone:(c,x,y)=>{const f=clamp((y-40)/215);return dark((lum(...c)-118)/112*(1-.62*f**1.3)+.02)}});
  await keep('cloud',await trim(await nums(pic(c).blur(.5))),88);
}

// ---- Hokusai's wave in two layers: the great one, and the one in front
{ const o=p=>p.map(([x,y])=>[180+x/1.9286,60+y/1.9286]);
  const great=poly([[0,288],[30,272],[60,250],[100,208],[140,172],...o([[0,178],[60,128],[150,78],[250,40],[340,30],[430,17],[472,27],[500,52],[552,66],[604,100],[664,120],[690,150],[686,170],[676,182],[704,212],[706,240],[690,268],[708,268],[752,257],[810,274],[810,570],[790,572],[760,545],[745,500],[700,505],[684,512],[640,490],[604,498],[600,455],[584,440],[594,402],[566,408],[540,440],[500,446],[478,482],[466,540],[458,617]]),[416,410],[430,450],[452,492],[486,540],[520,566],[540,600],[540,700],[0,700]]);
  // The sky is yellower than the foam, and greyer further down.
  const sky=(c,x,y)=>(c[0]-c[2]>38&&lum(...c)>165)||(y>270&&x>400&&c[0]-c[2]>8&&lum(...c)>95&&lum(...c)<222&&c[0]-c[2]<60);
  await keep('wave-great',await lift('great-wave',[0,50,600,640],{path:great,blur:.5,bg:sky,deep:26}),88);
  const front=poly([[0,600],[60,594],[110,593],[150,588],[190,572],[225,543],[262,515],[292,484],[318,461],[345,449],[372,455],[395,466],[415,482],[440,506],[462,528],[490,547],[520,556],[545,590],[570,600],[600,606],[600,800],[0,800]]);
  await keep('wave-front',await lift('great-wave',[0,440,600,360],{path:front,blur:.5}),88);
}
// ---- Fuji
{ const see=c=>clamp((150-lum(...c))/26);
  const peak=poly([[0,319],[28,309],[60,297],[86,285],[112,272],[136,258],[160,244],[182,232],[202,222],[222,206],[241,190],[256,176],[270,163],[281,151],[292,139],[300,131],[306,127],[313,133],[318,132],[323,127],[329,131],[336,127],[342,127],[348,133],[354,142],[364,152],[374,164],[386,180],[400,196],[416,211],[432,223],[450,237],[470,250],[490,260],[508,267],[530,275],[560,284],[600,296],[600,470],[0,470]]);
  await keep('fuji',await lift('fuji-lake',[0,118,600,300],{path:peak,blur:.6}),90);
  // Islands and cedars, cut along their own outlines
  const lake=(c)=>lum(...c)>150&&c[0]-c[2]<62&&c[0]>c[1]-6;
  await keep('isle-a',await trim(await lift('fuji-lake',[262,400,280,100],{path:poly([[266,484],[274,462],[300,446],[318,434],[345,420],[372,414],[410,414],[430,420],[470,424],[505,436],[528,452],[530,472],[505,482],[470,484],[440,488],[400,494],[340,494],[290,492]]),blur:.5,bg:lake,deep:30})),90);
  await keep('isle-b',await trim(await lift('fuji-lake',[0,490,180,85],{path:poly([[0,502],[30,500],[80,508],[86,520],[130,516],[150,530],[166,550],[164,566],[130,570],[90,572],[40,562],[0,562]]),blur:.5,bg:lake,deep:30})),90);
  await keep('isle-c',await trim(await lift('fuji-lake',[490,480,110,75],{path:poly([[498,540],[500,524],[520,512],[528,500],[545,494],[570,488],[600,488],[600,552],[560,550],[520,546]]),blur:.5,bg:lake,deep:30})),90);
  const cedar=(c)=>clamp((168-lum(...c))/30)*(c[0]<c[2]+34?1:0);
  await keep('cedars-a',await trim(await lift('fuji-lake',[190,250,250,190],{path:poly([[196,380],[206,320],[222,296],[250,300],[268,318],[310,305],[326,270],[346,258],[372,262],[384,290],[402,310],[420,340],[432,380],[432,430],[330,430],[322,392],[290,372],[240,372]]),blur:.6,see:cedar})),90);
  await keep('cedars-b',await trim(await lift('fuji-lake',[404,236,150,125],{path:poly([[410,340],[414,300],[432,284],[440,262],[462,276],[470,248],[490,242],[506,262],[520,290],[540,300],[536,316],[470,350],[420,352]]),blur:.6,see:cedar})),90);
  await keep('cedars-c',await trim(await lift('fuji-lake',[520,186,80,125],{path:poly([[526,306],[530,270],[546,250],[556,214],[570,192],[588,200],[600,226],[600,270],[575,290],[545,306]]),blur:.6,see:cedar})),90);
  await sharp(PUB+'art/fuji-lake.webp').extract({left:0,top:0,width:600,height:118}).webp({quality:90}).toFile(OUT+'fuji-sky.webp');
  await sharp(PUB+'art/fuji-lake.webp').extract({left:180,top:560,width:340,height:220}).webp({quality:88}).toFile(OUT+'fuji-lake.webp');
}
// ---- Hiroshige's foxes and their fires
{ const pale=c=>clamp((lum(...c)-118)/52)*clamp((c[0]-c[2]+10)/20), ink=[30,26,40];
  const fox=async(n,box,pts)=>{const p=await lift('foxfires',box,{path:poly(pts),blur:.4,see:c=>pale(c)});
    // The black line round each fox belongs to it
    const g=await nums(pic(p).blur(1.1));for(let i=0;i<p.d.length;i+=4){const a=p.d[i+3]/255,b=clamp(g.d[i+3]/255*1.9),t=Math.max(a,b);if(t>.01){for(let k=0;k<3;k++)p.d[i+k]=(p.d[i+k]*a+ink[k]*(t-a))/t;p.d[i+3]=255*t}}
    await keep(n,await trim(p),92)};
  const C=2.7,o=p=>p.map(([x,y])=>[120+x/C,440+y/C]);
  await fox('fox-a',[140,445,85,135],o([[118,88],[128,82],[140,100],[168,122],[166,134],[134,134],[140,170],[180,205],[206,250],[210,284],[200,310],[188,340],[140,364],[72,368],[70,350],[130,340],[104,330],[104,318],[124,308],[118,256],[84,252],[86,230],[112,222],[104,170],[104,120]]));
  await fox('fox-b',[178,535,65,130],o([[258,300],[266,276],[280,274],[292,294],[316,318],[312,328],[288,332],[284,370],[288,402],[284,430],[262,470],[244,470],[238,520],[240,594],[222,596],[208,530],[196,490],[192,560],[188,584],[164,586],[158,520],[176,488],[172,430],[196,400],[240,376],[252,340]]));
  await fox('fox-c',[215,545,65,140],o([[366,312],[380,308],[392,324],[416,352],[412,376],[396,380],[398,420],[394,466],[380,510],[384,590],[346,590],[342,520],[332,510],[336,640],[318,644],[304,600],[298,560],[290,636],[268,640],[270,540],[276,492],[300,450],[336,424],[362,400],[362,350]]));
  await fox('fox-d',[278,530,65,130],o([[474,272],[484,262],[496,274],[502,300],[498,340],[516,382],[548,398],[572,430],[580,470],[578,564],[556,568],[552,520],[540,520],[530,582],[512,584],[520,520],[518,482],[500,462],[484,524],[460,522],[474,470],[440,486],[434,474],[460,452],[482,440],[462,400],[452,366],[462,330],[470,300]]));
  await fox('fox-e',[318,508,62,125],o([[540,236],[560,210],[578,200],[596,206],[600,240],[596,300],[640,314],[676,340],[690,380],[690,494],[672,496],[668,430],[660,420],[648,506],[626,506],[646,420],[640,400],[606,384],[590,462],[572,462],[584,390],[534,376],[534,364],[566,358],[552,330],[562,290],[560,250]]));
  const fl=[];for(const[x,y,w,h]of[[182,447,14,46],[218,440,12,46],[312,498,17,30],[238,536,14,32],[274,552,14,36],[306,534,14,40]]){const p=await lift('foxfires',[x,y,w,h],{see:c=>clamp((c[0]-c[2]-46)/50)*clamp((c[0]-110)/60)});const t=await trim(p);fl.push(t)}
  for(const[i,f]of fl.entries())if(i!==2)await keep('flame-'+i,f,92);
}

// ---- leaves: Caravaggio's vine, Zurbarán's orange tree; Merian's are in the game already
{ const o=p=>p.map(([x,y])=>[380+x/5.4,360+y/5.4]);
  const vine=poly(o([[292,488],[230,484],[160,480],[100,466],[95,440],[42,428],[72,396],[60,360],[46,330],[84,326],[70,240],[104,228],[140,250],[138,200],[136,150],[152,140],[178,164],[202,152],[222,140],[240,122],[262,136],[268,100],[290,80],[318,56],[334,48],[346,76],[382,102],[380,140],[392,150],[384,190],[410,184],[440,160],[470,140],[512,128],[514,158],[572,122],[580,140],[652,114],[656,150],[640,170],[660,196],[664,254],[640,290],[642,350],[700,392],[740,430],[694,462],[688,480],[656,514],[600,520],[570,524],[606,546],[618,604],[560,652],[500,640],[470,668],[420,640],[370,570],[330,520],[300,498]]));
  const green=ramp(['#1f2a17','#48602c','#8aa04f','#d8dfa4'],.82);
  await hold('leaf-vine',await trim(await lift('fruit-boy',[384,364,140,122],{path:vine,blur:.7,see:c=>clamp((lum(...c)-14)/14),tone:c=>{const k=green((lum(...c)-14)/150);return k.map((v,i)=>v*.55+clamp(c[i]*1.5,0,255)*.45)}})),92);
  const p=1.841,q=a=>a.map(([x,y])=>[80+x/p,60+y/p]);
  const orange=async(n,box,pts)=>hold(n,await trim(await lift('lemons-and-rose',box,{path:smooth(q(pts)),blur:.7,tone:c=>c.map((v,i)=>clamp(v*[1.75,1.7,1.6][i]+[10,14,4][i],0,255))})),92);
  await orange('leaf-orange-a',[112,75,100,80],[[76,118],[90,98],[120,88],[160,90],[200,104],[222,124],[206,140],[160,148],[112,144],[84,134]]);
  await orange('leaf-orange-b',[108,70,100,80],[[92,82],[110,62],[150,40],[204,34],[208,44],[180,70],[140,88],[104,96]]);
  await orange('leaf-orange-c',[385,135,85,125],[[584,150],[614,160],[650,172],[676,196],[686,232],[676,276],[654,312],[646,346],[636,316],[636,280],[648,240],[640,210],[618,180]]);
}
// ---- Dürer's feathers, from the wing of his Nemesis, turned white
{ const C2=2.7,a=p=>p.map(([x,y])=>[x/C2,190+y/C2]),C3=2.842,b=p=>p.map(([x,y])=>[120+x/C3,200+y/C3]);
  const F=[[a([[22,105],[60,86],[110,64],[160,45],[210,28],[262,14],[306,2],[330,20],[290,58],[245,78],[190,98],[140,119],[90,128],[42,120]]),a([[22,107],[90,98],[170,72],[250,46],[330,18]])],
   [a([[127,160],[160,134],[210,111],[260,88],[310,66],[360,40],[402,18],[430,40],[392,86],[342,118],[300,141],[250,161],[200,173],[150,174]]),a([[127,163],[190,145],[270,113],[350,74],[420,30]])],
   [b([[136,232],[158,198],[190,158],[230,113],[270,78],[314,46],[340,60],[302,96],[262,136],[227,176],[202,216],[170,242],[146,242]]),b([[138,240],[176,206],[220,152],[270,104],[328,54]])],
   [b([[214,268],[240,220],[268,170],[300,118],[332,76],[380,70],[352,112],[327,162],[302,216],[277,256],[246,290],[222,288]]),b([[222,290],[258,236],[292,176],[322,122],[356,72]])]];
  const white=ramp(['#6f7b92','#a9b3c4','#dfe4ea','#ffffff'],.78),quill=[246,236,214];
  for(const[i,[out,axis]]of F.entries()){
    const xs=out.map(p=>p[0]),ys=out.map(p=>p[1]),bx=Math.max(0,Math.floor(Math.min(...xs))-3),by=Math.floor(Math.min(...ys))-3,box=[bx,by,Math.ceil(Math.max(...xs))+3-bx,Math.ceil(Math.max(...ys))+3-by];
    const p=await lift('nemesis',box,{path:smooth(out),blur:.7,tone:c=>white((lum(...c)-34)/176)}),half=17,R=3;
    const s=await straighten(p,axis.map(([x,y])=>[x-bx,y-by]),half,R),extra=Math.round(s.w*.13),W=s.w+extra,H=s.h,d=Buffer.alloc(W*H*4),mid=H/2;
    for(let x=0;x<W;x++){const u=x/s.w;let lo=mid,hi=mid;if(x<s.w)for(let y=0;y<H;y++)if(s.d[(y*s.w+x)*4+3]>100){lo=Math.min(lo,y);hi=Math.max(hi,y)}
      // It narrows to its quill, with loose down along the last part.
      const close=u<.66?1:Math.max(0,1-((u-.66)/.36)**1.5),down=u>.6?.72+.2*Math.sin(x*.19+2*Math.sin(x*.07))+.12*Math.sin(x*.43+1):1;
      for(let y=0;y<H;y++){const k=(y*W+x)*4,off=y+.5-mid;let c=[255,255,255],al=0;if(x<s.w){const j=(y*s.w+x)*4;c=[s.d[j],s.d[j+1],s.d[j+2]];const room=(off<0?mid-lo:hi-mid)*close*(u>.6?1-(1-down)*Math.min(1,(u-.6)*6):1);al=s.d[j+3]/255*clamp((room-Math.abs(off))/(u>.6?3+9*(u-.6)*2.5:3)+.5)*(u>.9?clamp((1.02-u)/.12):1)}
        const th=u<.06?0:clamp((u-.06)*5)*(1.1+2.1*Math.min(1,u))*(u>1?clamp((1.13-u)/.05)*.5+.5:1),q=u<1.125?clamp(th/2+.5-Math.abs(off)):0;const t=q+al*(1-q);if(t>0){for(let m=0;m<3;m++)d[k+m]=(quill[m]*(off>0?.86:1)*q+c[m]*al*(1-q))/t;d[k+3]=255*t}}}
    await hold('feather-'+i,await trim({w:W,h:H,d}));
  }
  // They lie next to each other in one picture, like the pieces of every floating effect, with their quills on the right.
  const row=[0,1,2,3].map(i=>cut.get('feather-'+i)),cw=Math.max(...row.map(p=>p.w)),ch=Math.max(...row.map(p=>p.h));
  await sharp({create:{width:cw*4,height:ch,channels:4,background:clear}}).composite(await Promise.all(row.map(async(p,i)=>({input:await pic(p).png().toBuffer(),left:cw*i+cw-p.w,top:Math.round((ch-p.h)/2)})))).webp({quality:90,alphaQuality:95}).toFile(ui+'motes/feathers.webp');
  const flake=await sharp(await pic(row[0]).resize(132).png().toBuffer()).rotate(-38,{background:clear}).png().toBuffer(),m=await sharp(flake).metadata();
  await sharp({create:{width:160,height:160,channels:4,background:clear}}).composite([{input:flake,left:Math.round((160-m.width)/2),top:Math.round((160-m.height)/2)}]).png().toBuffer().then(b=>sharp(b).extract({left:16,top:16,width:128,height:128}).webp({quality:88,alphaQuality:92}).toFile(ui+'swatches/feathers.webp'));
}
// ---- slim mouldings that follow a rounded card: the game's own frame, bent round the corners
{ const f=await art('ui/frame-plain.webp'),K=3,W=360*K,H=480*K;
  const DY={gilt:['#3f2408','#b9822c','#f3cf7a','#fff6d2'],silver:['#2e343c','#97a2af','#e6edf4','#ffffff'],ebony:['#070506','#2a2226','#6d6067','#c9bcc2'],pewter:['#12171f','#465361','#8c9aa8','#dfe8f0'],pearl:['#8a7a56','#d9c998','#fff8e2','#ffffff'],twig:['#1d1409','#4c3a1c','#84693a','#c4a871']};
  // brightness along the moulding, evened out
  const src=[];for(let v=0;v<61;v++){src.push([]);for(let u=0;u<330;u++){const o=((110+u)*f.w+v)*3;src[v].push(lum(f.d[o],f.d[o+1],f.d[o+2]))}}
  const all=src.flat().sort((a,b)=>a-b),lo=all[Math.floor(all.length*.04)],hi=all[Math.floor(all.length*.975)];
  const rim=(px,py,r)=>{const qx=Math.abs(px-180)-(180-r),qy=Math.abs(py-240)-(240-r);const ox=Math.max(qx,0),oy=Math.max(qy,0),l=Math.hypot(ox,oy);let n;if(l>0&&qx>0&&qy>0)n=[ox/l,oy/l];else n=qx>qy?[1,0]:[0,1];return[l+Math.min(Math.max(qx,qy),0)-r,n[0]*Math.sign(px-180),n[1]*Math.sign(py-240)]};
  for(const[name,band]of[['gilt',8],['silver',8],['ebony',8],['pewter',9],['pearl',8],['twig',6]]){
    const tone=ramp(DY[name]),d=Buffer.alloc(W*H*4);
    for(let y=0;y<H;y++)for(let x=0;x<W;x++){const px=(x+.5)/K,py=(y+.5)/K,[s,nx,ny]=rim(px,py,40);if(s>.4||s<-band-.6)continue;
      const v=clamp(-s/band)*60.99,ang=Math.atan2(ny,nx),along=(Math.abs(nx)>Math.abs(ny)?py:px)*1.9+ang*30,u=((along%330)+330)%330,u0=Math.floor(u),v0=Math.min(60,Math.floor(v)),t=(src[v0][u0]*(1-u+u0)+src[v0][(u0+1)%330]*(u-u0));
      // the profile is rounded, and the light comes from the upper left
      const tilt=(v/61-.5)*1.5,light=.86+.3*(-nx*.45-ny*.85)*(.35-tilt)+.1,c=tone(clamp((t-lo)/(hi-lo))*.92+.04).map(z=>z*light),i=(y*W+x)*4;
      for(let k=0;k<3;k++)d[i+k]=clamp(c[k],0,255);d[i+3]=255*clamp(.5-s*K)*clamp((s+band)*K+.5);}
    const slim=['gilt','silver','ebony'].includes(name),p={w:W,h:H,d},half=await scale(p,720);
    if(slim){await save(half,ui+'rim/slim-'+name);await pic(p).extract({left:0,top:0,width:48*K,height:48*K}).resize(128,128).webp({quality:88,alphaQuality:92}).toFile(ui+'swatches/slim-'+name+'.webp')}
    if(!slim||name==='ebony')await keep('rim-'+name,half);
  }
}

// ---- halo: the scrollwork of the gilt frame laid round a disc, seen from below like the halos of the Renaissance
{ const f=await art('ui/frame-plain.webp'),R=2,rx=150*R,ry=36*R,W=2*rx+20,H=2*ry+30,d=Buffer.alloc(W*H*4),gold=ramp(['#5a2f04','#c98a1e','#ffd565','#fff7cf'],.72);
  const src=(u,v)=>{const y=100+((u%300)+300)%300,x=clamp(v,0,60),a=Math.floor(x),b=Math.floor(y),g=(i,j)=>{const o=(j*f.w+Math.min(60,i))*3;return lum(f.d[o],f.d[o+1],f.d[o+2])};return(g(a,b)*(1-x+a)+g(a+1,b)*(x-a))*(1-y+b)+(g(a,b+1)*(1-x+a)+g(a+1,b+1)*(x-a))*(y-b)};
  for(let y=0;y<H;y++)for(let x=0;x<W;x++){const i=(y*W+x)*4;let C=[0,0,0],A=0;
    // its thickness first, a little lower, then the face
    for(const[dy,edge]of[[5*R,1],[2.5*R,1],[0,0]]){const px=(x+.5-W/2)/rx,py=(y+.5-H/2+3*R-dy)/ry,r=Math.hypot(px,py),ang=Math.atan2(py,px),inn=.77,g=Math.hypot(px/rx,py/ry)/r||1e-3,a=clamp((1-r)/g+.5)*clamp((r-inn)/g+.5);if(a<=0)continue;
      const v=(1-r)/(1-inn),t=src(ang*150,4+v*52),shine=.8+.34*Math.cos(ang*2+.9)+.12*Math.cos(ang*5),c=gold(clamp((t-34)/150)*.9+.06).map(z=>z*(edge?.42:shine));
      for(let k=0;k<3;k++)C[k]=c[k]*a+C[k]*(1-a);A=a+A*(1-a);}
    if(A>0){for(let k=0;k<3;k++)d[i+k]=clamp(C[k]/A,0,255);d[i+3]=255*A}}
  const p={w:W,h:H,d};await keep('halo',await trim(p),92);
}
// ---- the moon of The Starry Night, with its light
{ const X=872,Y=112;const a=await art('room.starry-village');const r=86;
  const p=await lift('room.starry-village',[X-r,Y-r,2*r,2*r],{see:(c,x,y)=>{const f=Math.hypot(x-X,y-Y)/r;return clamp((c[0]+c[1]-c[2]*.75-70)/120)*clamp((1-f)*2.2)**1.3+clamp(.5-f)*2.4},tone:c=>c.map((v,k)=>clamp(v*1.1+8,0,255))});await keep('moon',p,90);
}

/** a soft dark edge under a leaf, so that a heap of them has depth */
const under=async(p,pad=8,soft=3.2,much=.75)=>{const b=await nums(pic(p).extend({top:pad,bottom:pad,left:pad,right:pad,background:clear})),g=await nums(pic(b).blur(soft));for(let i=0;i<b.d.length;i+=4){const a=b.d[i+3]/255,s=g.d[i+3]/255*much*(1-a),t=a+s;if(t>0){for(let k=0;k<3;k++)b.d[i+k]=b.d[i+k]*a/t;b.d[i+3]=255*t}}return b};
for(let i=0;i<4;i++){const c=await nums(sharp(PUB+'ui/motes/leaves.webp').extract({left:i*150,top:0,width:150,height:150}).modulate({hue:22,saturation:1.15,brightness:1.02}));const p=await under(c,10,4);await keep('leaf-m'+i,p,90)}
{const c=await nums(sharp(PUB+'ui/motes/leaves.webp').extract({left:600,top:0,width:150,height:150}).modulate({saturation:1.1}));const p=await under(c,10,4);await keep('leaf-m4',p,90)}
for(const n of ['leaf-vine','leaf-orange-a','leaf-orange-b','leaf-orange-c']){const p=await under(cut.get(n),n==='leaf-vine'?8:6,n==='leaf-vine'?3.4:2.4);await keep(n,p,90)}
await sharp(PUB+'art/great-wave.webp').extract({left:60,top:4,width:520,height:60}).resize(360,480,{fit:'fill'}).webp({quality:86}).toFile(OUT+'wave-sky.webp');
await sharp(PUB+'art/foxfires.webp').modulate({brightness:1.5,saturation:1.2}).webp({quality:86}).toFile(OUT+'fox-night.webp');
// The wind of The Starry Night in its own colours, for the border that isn't a rainbow.
await sharp(PUB+'art/room.starry-village.webp').extract({left:318,top:122,width:320,height:190}).resize(960,570,{kernel:'lanczos3'}).modulate({saturation:1.2,brightness:1.08}).webp({quality:88}).toFile(ui+'live/starry-wind.webp');
