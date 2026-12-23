#!/usr/bin/env node
// Optional snapshot of the slot time. Run before wallpaper.mjs with matching flags.
import fs from 'node:fs';
import path from 'node:path';
import {execFileSync} from 'node:child_process';

const args=process.argv.slice(2);
const preview=args[1]==='--preview';
const option=preview?2:1, verify=args[option]==='--verify';
const check=(ok,why)=>{ if(!ok) throw Error(why) };
const pair=(a,p)=>Array.isArray(a)&&a.length===2&&a.every(p);
check(args.length===option+(verify?2:0),'Expected node clock.mjs project.json [--preview] [--verify directory]');
const config=path.resolve(args[0]);
const p=JSON.parse(fs.readFileSync(config,'utf8'));
const {size=[3840,2160],count=24,overlays,clock={}}=p;
const {style,center=[0.5,0.5]}=clock;
const analog=style==='analog', segmented=style==='segmented';
const {width=segmented?352:0.18,height=72,theme=segmented?'dark':'light'}=clock;
check(['analog','digital','segmented'].includes(style),'Choose analog, digital or segmented for clock.style');
check(['light','dark'].includes(theme),'Choose a light or dark clock face');
check(pair(size,x=>Number.isInteger(x)&&!(x%2)&&x>=64&&x<=16384),'Expected even canvas dimensions from 64 to 16384');
check(pair(center,x=>Number.isFinite(x)&&x>=0&&(segmented||x<=1)),'Use fractional [x,y] for clock.center, or pixels for segmented');
check(Number.isInteger(count)&&count>=2&&count<=96&&1440%count===0,'count must divide 1440, from 2 to 96');
const [W,H]=size;
if(segmented){
  check(Number.isInteger(width)&&width>=128&&Number.isInteger(height)&&height>=28,
    'Segmented width and height are pixels, at least 128 x 28');
}else check(Number.isFinite(width)&&width>0&&width<=1,'clock.width is a fraction of the shorter canvas side');
const w=segmented?width:Math.round(width*Math.min(W,H)), h=segmented?height:analog?w:Math.round(w*0.42);
const [cx,cy]=center.some(x=>x>1)?center:[W*center[0],H*center[1]];
check(w>=48,'Increase the clock width to at least 48 pixels');
const pad=n=>String(n).padStart(2,'0');
const times=Array.from({length:count},(_,i)=>i*(1440/count));
const label=t=>pad(Math.floor(t/60))+':'+pad(t%60);
const tag=t=>label(t).replace(':','');
const validTime=k=>typeof k==='string'&&/^([01]\d|2[0-3]):[0-5]\d$/.test(k);
const keys=preview?Object.keys(p.frames??{}):[];
const stamp=p.cover===undefined?(keys.length===1?keys[0]:label(times[Math.floor(count/2)])):p.cover;
check(validTime(stamp),'cover must be HH:MM in 24-hour time');
const cover=Number(stamp.slice(0,2))*60+Number(stamp.slice(3));
check(preview||times.includes(cover),'cover must be an HH:MM slot on the schedule');
const slots=preview?[cover]:times;
const offsets=segmented?(clock.offsets??{}):{};
check(typeof offsets==='object'&&!Array.isArray(offsets),'Use clock.offsets keyed by HH:MM');
for(const [k,v] of Object.entries(offsets)){
  check((preview?validTime(k):times.some(t=>label(t)===k))&&pair(v,Number.isInteger),
    'Expected a scheduled HH:MM and integer [dx,dy] in clock.offsets at '+k);
}
const position=t=>{
  const [dx,dy]=offsets[label(t)]??[0,0];
  return [Math.round(cx-w/2)+dx,Math.round(cy-h/2)+dy];
};
for(const t of slots){
  const [x,y]=position(t);
  check(x>=0&&y>=0&&x+w<=W&&y+h<=H,'Clock crosses the canvas edge at '+label(t)+'. Move or shrink it.');
}
if(verify){
  if(!segmented){
    console.log(JSON.stringify({style,skipped:'Only segmented displays support automatic readback'}));
    process.exit(0);
  }
  const dir=path.resolve(args[option+1]);
  for(const t of slots){
    const file=path.join(dir,preview?'sample.jpg':tag(t)+'.jpg');
    const [x,y]=position(t);
    try {
      const actual=readPanel(file,x,y);
      check(actual===tag(t),'Expected '+tag(t)+', read '+actual);
    }catch(error){throw Error(file+' — '+error.message)}
  }
  console.log(JSON.stringify({dir,style,verified:slots.length,cover:label(cover)}));
  process.exit(0);
}
check(typeof overlays==='string'&&overlays.trim(),'Set overlays to a fresh folder for clock PNGs');
const dest=path.resolve(path.dirname(config),overlays);
const out=path.resolve(path.dirname(config),p.out??'export');
check(dest!==out&&!dest.startsWith(out+path.sep),'Keep overlays outside the export folder');
check(!fs.existsSync(dest),'Choose a fresh overlays directory. Existing files are never replaced.');
const [face,ink,accent]=theme==='light'?['#fbf8f0e8','#192632','#ad4a22']:['#111e2deb','#faf8f0','#ffad6b'];
const dial=['-fill',face,'-draw','circle 499.5,499.5 499.5,4.5','-stroke',ink];
const point=(degrees,r)=>{
  const angle=Math.PI*degrees/180;
  return (499.5+r*Math.sin(angle)).toFixed(3)+','+(499.5-r*Math.cos(angle)).toFixed(3);
};
const line=(degrees,start,end)=>'line '+point(degrees,start)+' '+point(degrees,end);
if(analog) for(let i=0;i<60;i++){
  const major=i%5===0;
  dial.push('-strokewidth',major?'17':'6','-draw',line(6*i,major?376:422,450));
}
function faceAt(t) {
  if(segmented) return ['-draw',panel(tag(t))];
  if(!analog) return ['-fill',face,'-draw','roundrectangle 4,4 995,415 94,94',
    '-fill',ink,'-font','DejaVu-Sans','-pointsize','282','-gravity','center','-annotate','+0-3',label(t)];
  // Each minute advances the hour hand by 0.5 degrees.
  return [...dial,'-strokewidth','38','-draw',line((t%720)*0.5,-30,252),
    '-strokewidth','21','-draw',line((t%60)*6,-42,355),
    '-stroke','none','-fill',accent,'-draw','circle 499.5,499.5 499.5,471.5'];
}
execFileSync('magick',['-version']);
fs.mkdirSync(path.dirname(dest),{recursive:true});
fs.mkdirSync(dest);
for(const t of slots){
  const name=tag(t)+'.png', [x,y]=position(t);
  execFileSync('magick',['-limit','thread','2','-size',segmented?'1056x216':analog?'1000x1000':'1000x420','xc:none',
    ...faceAt(t),'-resize',w+'x'+h+'!','-background','none','-gravity','northwest',
    '-extent',W+'x'+H+'-'+x+'-'+y,'+repage','-strip','-depth','8','-define','png:compression-level=2',
    'PNG32:'+name],{cwd:dest});
}
console.log(JSON.stringify({dest,style,theme:segmented?'dark':theme,pixels:[...position(cover),w,h],frames:slots.length,cover:label(cover)}));

// Draw at 3x resolution. The panel and glyphs use only built-in drawing primitives.
function panel(hhmm){
  const masks=['1111110','0110000','1101101','1111001','0110011','1011011','1011111','1110000','1111111','1111011'];
  const lit=['roundrectangle 172,23 180,31 1,1','roundrectangle 172,41 180,49 1,1'];
  const unlit=[];
  function bar(x,y,n,vertical=false){
    const points=[[0,0],[3.5,-3.5],[n-3.5,-3.5],[n,0],[n-3.5,3.5],[3.5,3.5]];
    return 'polygon '+points.map(([i,j])=>vertical?[x+j,y+i]:[x+i,y+j]).join(' ');
  }
  function digit(d,left){
    if(d==='1'){
      // A short flag keeps a narrow 1 distinct from the separator.
      const x=left+12.5;
      lit.push('polygon '+[[x-12.5,20],[x-3,10.5],[x+3.5,10.5],[x+3.5,31],[x,34.5],
        [x-3.5,31],[x-3.5,20],[x-7,23.5],[x-12.5,23.5]].join(' '),bar(x,37.5,19,true));
      return;
    }
    const x=left+3.5;
    const segments=[bar(x+1.5,14,35),bar(x+38,15.5,19,true),bar(x+38,37.5,19,true),
      bar(x+1.5,58,35),bar(x,37.5,19,true),bar(x,15.5,19,true),bar(x+1.5,36,35)];
    segments.forEach((s,i)=>(masks[d][i]==='1'?lit:unlit).push(s));
  }
  for(const side of [-1,1]){
    const digits=side<0?hhmm.slice(0,2):hhmm.slice(2);
    const [a,b]=Array.from(digits,d=>d==='1'?16:45);
    const gap=digits==='11'?19:11, span=a+gap+b;
    const left=176+side*(32+span*0.36)-span/2;
    digit(digits[0],left);
    digit(digits[1],left+a+gap);
  }
  const details=[];
  for(const side of [-1,1]){
    const x=176+side*162;
    for(let i=-4;i<=4;i++){
      const end=x-side*(i===0?21:i%4===0?15:7);
      details.push('rectangle '+Math.min(x,end)+','+(35+5*i)+' '+Math.max(x,end)+','+(36+5*i));
    }
  }
  const lights=lit.join(' ');
  return [
    "scale 3,3 fill '#07151e' stroke '#67cddd' stroke-width 1.2 roundrectangle 1,1 351,71 5,5",
    "stroke none fill '#1a4255' roundrectangle 5,5 347,67 4,4",
    "fill '#061d2b' roundrectangle 6,6 346,66 3,3",
    "fill '#459bb2' "+details.join(' '),
    "fill '#103348' "+unlit.join(' '),
    "stroke-linejoin round fill '#08546a' stroke '#08546a' stroke-width 5 "+lights,
    "fill '#10c4d8' stroke '#10c4d8' stroke-width 1.6 "+lights,
    "stroke none fill '#dbffff' "+lights
  ].join(' ');
}

// Locate the five bright groups in the finished JPEG independently of the expected
// digits and their widths. Normalize the crop so smaller panels use the same probes.
function readPanel(file,x,y){
  const gray=execFileSync('magick',['-limit','thread','2','JPEG:'+file,'-crop',w+'x'+h+'+'+x+'+'+y,
    '+repage','-resize','352x72!','-colorspace','Gray','-depth','8','gray:-']);
  check(gray.length===352*72,'Could not read clock region');
  const groups=[];
  for(let col=48;col<304;col++){
    let n=0;
    for(let row=8;row<64;row++) if(gray[row*352+col]>165) n++;
    if(n<3) continue;
    const last=groups.at(-1);
    if(!last||col-last[1]>3) groups.push([col,col+1]);
    else last[1]=col+1;
  }
  check(groups.length===5,'Expected four separate digits and a colon');
  const hot=(x,y)=>{
    let sum=0;
    for(let j=-1;j<=1;j++) for(let i=-1;i<=1;i++) sum+=gray[(y+j)*352+x+i];
    return sum>9*155;
  };
  const patterns={abcdef:0,bc:1,abdeg:2,abcdg:3,bcfg:4,acdfg:5,acdefg:6,abc:7,abcdefg:8,abcdfg:9};
  return groups.map(([start,end],i)=>{
    check(!i||start-groups[i-1][1]>=6,'Digit collision');
    const span=end-start;
    if(i===2){
      check(span>=5&&span<=12&&hot(176,27)&&hot(176,45)&&!hot(176,36),'Invalid separator');
      return '';
    }
    const right=end-4;
    if(span>=11&&span<=20&&hot(right,25)&&hot(right,47)) return '1';
    check(span>=34&&span<=49,'Unexpected digit width '+span);
    const points=[[-19,14],[0,25],[0,47],[-19,58],[-38,47],[-38,25],[-19,36]];
    const code=points.map(([dx,y],j)=>hot(right+dx,y)?'abcdefg'[j]:'').join('');
    check(Object.hasOwn(patterns,code),'Invalid segment pattern '+code);
    return patterns[code];
  }).join('');
}
