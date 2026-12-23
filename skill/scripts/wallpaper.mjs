#!/usr/bin/env node
// File-based renderer for registered stills. Creative image generation happens upstream.
import fs from 'node:fs';
import path from 'node:path';
import {tmpdir} from 'node:os';
import {fileURLToPath} from 'node:url';
import {execFileSync} from 'node:child_process';
import {createHash} from 'node:crypto';
const here=path.dirname(fileURLToPath(import.meta.url));
function run(bin,args,opts={}) {
  return execFileSync(bin,args.map(String),{encoding:'utf8',stdio:['ignore','pipe','inherit'],...opts})?.trim() ?? "";
}
function check(ok,why) {if(!ok) throw Error(why)}
const mag=(...args)=>run('magick',['-limit','thread','3',...args]);
function pair(x,ok) {return Array.isArray(x)&&x.length===2&&x.every(ok)}
const dims=x=>pair(x,v=>Number.isInteger(v)&&v>=64&&v<=16384);
const pad=n=>String(n).padStart(2,'0');
const tag=t=>pad(Math.floor(t/60))+pad(t%60);
const clock=t=>tag(t).slice(0,2)+':'+tag(t).slice(2);
const saveJSON=(file,obj)=>fs.writeFileSync(file,JSON.stringify(obj,null,2)+'\n');
const inf=(file)=>run('magick',['identify','-ping','-format','%w %h',file+'[0]']).split(' ').map(Number);
const pathOf=(s)=>path.resolve(path.dirname(config),s);
const argv=process.argv.slice(2);
if(argv.includes('--help') || !argv.length) {
  console.log('node wallpaper.mjs project.json [--preview | --plan]\nSee references/export.md. Preview needs only one source image.'); process.exit(argv.length?0:1)
}
const preview=argv.includes('--preview'), planning=argv.includes('--plan');
check(argv.length===((preview||planning)?2:1),'Expected project.json [--preview | --plan]');
const config=path.resolve(argv.find(x=>!x.startsWith('--')));
const p=JSON.parse(fs.readFileSync(config,'utf8'));
const {size=[3840,2160],count=24,targets=['images'],screens=[],focus=[.5,.5],mode='blend',font='DejaVu-Sans'}=p;
check(dims(size)&&size.every(x=>!(x%2)),'Choose even dimensions between 64 and 16384');
check(Number.isInteger(count)&&count>=2&&count<=96&&1440%count===0,'count must divide 1440, from 2 to 96');
check(pair(focus,x=>Number.isFinite(x)&&x>=0&&x<=1),'focus is [x,y] in 0..1');
check(Array.isArray(screens)&&screens.length<=12&&screens.every(dims),'screens needs up to 12 [width,height] pairs');
check(Array.isArray(targets)&&targets.length&&targets.every(t=>['mac','windows','gnome','mobile','video','images'].includes(t)),'Unknown target');
check(['blend','hold','exact'].includes(mode),'Choose blend, hold or exact');
check(typeof font==='string' && /^[\w ./-]+$/.test(font),'Use an installed font name or font path');
const seasons=['spring','summer','autumn','winter'];
const order=p.seasonOrder??seasons;
check(p.seasonOrder===undefined || (count===96 && Array.isArray(order) && order.length===4 &&
  seasons.every(k=>order.includes(k))),'seasonOrder must list each of spring, summer, autumn, winter once with count 96');
const seasonal=Boolean(p.seasons||p.seasonOrder);
check(!p.independent || mode==='exact' || planning,'For independent scenes choose exact mode');
check(!p.seasons || (count===96&&Array.isArray(p.seasons)&&p.seasons.length===4),'Quarter-hour seasons require 4 maps and count 96');
const [W,H]=size, wh=size.join('x'), step=1440/count, grid=Array.from({length:count},(_,i)=>i*step);
const valid=k=>typeof k==='string' && /^([01]\d|2[0-3]):[0-5]\d$/.test(k);
const keys=Object.keys(p.frames??{});
const stamp=p.cover??(preview&&keys.length===1?keys[0]:clock(grid[Math.floor(count/2)]));
check(valid(stamp),'cover must be a 24-hour HH:MM time');
const times=preview?[Number(stamp.slice(0,2))*60+Number(stamp.slice(3))]:grid;
const cover=times.findIndex(t=>clock(t)===stamp);
check(cover>=0,'cover must match a scheduled time');
const laneOf=t=>Math.floor((t%60)/15);
const out=pathOf(p.out??'export');
const dest=(...parts)=>path.join(out,...parts);
const exists=f=>fs.existsSync(f)&&fs.statSync(f).isFile();
if(planning){
  check(!p.seasons,'Use seasonOrder with a single frames map for --plan');
  check(p.count!==undefined,'Confirm count before making a plan');
  check(keys.every(k=>grid.some(t=>clock(t)===k)),'Unexpected source time in plan');
  const frames={}, missing=[], available=[];
  const rows=times.map(t=>{
    const time=clock(t), file=p.frames?.[time]??('sources/'+tag(t)+'.png');
    frames[time]=file;
    const found=exists(pathOf(file));
    (found?available:missing).push(time);
    return {time,...(seasonal?{season:order[laneOf(t)]}:{}),file,found};
  });
  const recipe={...p,mode:'exact',independent:p.independent??true,frames};
  console.log(JSON.stringify({recipe,rows,available:available.length,missing},null,2));
  process.exit(0);
}
check(Boolean(p.frames)!==Boolean(p.seasons),'Set either frames or seasons');
const maps=(p.seasons||[p.frames]).map(dict=>{
  const a=Object.entries(dict).map(([stamp,name])=>{
    check(/^([01]\d|2[0-3]):[0-5]\d$/.test(stamp),'Time must be HH:MM');
    const time=Number(stamp.slice(0,2))*60+Number(stamp.slice(3)), file=pathOf(name);
    check(/\.(png|jpe?g|webp|tiff?)$/i.test(file)&&exists(file),'Missing or unsupported anchor '+file);
    return {time,file}
  }).sort((a,b)=>a.time-b.time);
  check(a.length>=(preview?1:2),'Supply at least two different time anchors for each full cycle');
  return a;
});
const plan=times.map((t,i)=>{
  const lane=p.seasons?laneOf(t):0, a=maps[lane];
  const left=a.filter(e=>e.time<=t).at(-1)||a.at(-1);
  const right=a.find(e=>e.time>t)||a[0];
  const delta=(t-left.time+1440)%1440;
  check(preview||mode!=='exact'||!delta,'Missing exact frame '+clock(t));
  const mix=mode==='blend' && delta ? delta/((right.time-left.time+1440)%1440||1440) : 0;
  return {t,lane,left,right,mix}
});
const digest=file=>createHash('sha256').update(fs.readFileSync(file)).digest('hex');
if(p.independent && !preview){
  const seen=new Map();
  for(const {left,t} of plan){
    const hash=digest(left.file);
    check(!seen.has(hash),'Repeated source before overlays at '+clock(t)+' and '+seen.get(hash));
    seen.set(hash,clock(t));
  }
}
if(p.clock) check(p.overlays,'Set overlays and render the clock layers before export');
const approved=p.approved;
if(approved){
  check(!preview&&valid(approved.time)&&grid.some(t=>clock(t)===approved.time),'approved.time must be a full export slot');
  const file=pathOf(approved.file);
  check(exists(file)&&run('magick',['identify','-ping','-format','%m %wx%h',file])==='JPEG '+wh,
    'Use the final approved JPEG at the exact output size');
}
const overlays=p.overlays?pathOf(p.overlays):null;
const mark=t=>path.join(overlays,tag(t)+'.png');
if(overlays) for(const t of preview?[times[cover]]:times) check(exists(mark(t)),'Missing overlay '+clock(t));
const bounds=(w,h)=>{
  const ratio=(w/h)/(W/H), u=Math.min(1,ratio), v=Math.min(1,1/ratio);
  return [(1-u)/2,(1-v)/2,(1+u)/2,(1+v)/2];
};
const devices=(screens.length?screens:[size]).map(s=>({size:s,visible:bounds(...s)}));
const safe=devices.reduce((r,d)=>r.map((v,i)=>(i<2?Math.max:Math.min)(v,d.visible[i])),[0,0,1,1]);
check(!fs.existsSync(out),'Choose a fresh out folder. Will not replace an earlier export.');
run('magick',['-version']);
fs.mkdirSync(out,{recursive:true});
const temp=fs.mkdtempSync(path.join(tmpdir(),'wallpaper-'));
const cache=new Map(), sources=[];
function normalize(file) {
  if(cache.has(file)) return cache.get(file);
  const n=sources.length, result=path.join(temp,'src'+n+'.miff');
  const [w,h]=mag(file+'[0]','-auto-orient','-format','%w %h','info:').split(' ').map(Number);
  const s=Math.max(W/w,H/h), nw=Math.max(W,Math.round(w*s)), nh=Math.max(H,Math.round(h*s));
  const off=(n,span,f)=>Math.max(0,Math.min(n-span,Math.round(n*f-span/2)));
  const x=off(nw,W,focus[0]),y=off(nh,H,focus[1]);
  mag(file+'[0]','-auto-orient','-colorspace','sRGB','-background','black','-alpha','remove','-alpha','off',
      '-resize',nw+'x'+nh+'!','-crop',wh+'+'+x+'+'+y,'+repage','-depth','8','-strip',result);
  cache.set(file,result);
  sources.push({size:[w,h],scale:+s.toFixed(5),crop:[x,y,W,H]});
  return result;
}
function render({t,left,right,mix},target){
  if(approved?.time===clock(t)){
    fs.copyFileSync(pathOf(approved.file),target,fs.constants.COPYFILE_EXCL);
    return;
  }
  const args=[normalize(left.file)];
  if(mix) args.push(normalize(right.file),'-define','compose:args='+(100*mix).toFixed(6),'-compose','blend','-composite');
  if(overlays) {
    check(inf(mark(t)).join('x')===wh,'Overlay size mismatch '+clock(t));
    args.push(mark(t),'-compose','over','-composite');
  }
  mag(...args,'-colorspace','sRGB','-strip','-sampling-factor','4:4:4','-quality','95',target);
  check(inf(target).join('x')===wh,'Wrong output size at '+clock(t));
}
function sheet(cards,cols,width,height,target){
  const cardsOut=cards.map(({file,label,w,h},i)=>{
    const tile=path.join(temp,'tile'+i+'.png');
    const z=Math.min(width/w,height/h), rect=Math.round(w*z)+'x'+Math.round(h*z);
    mag(file,'-resize',rect+'^','-gravity','center','-extent',rect,'-background','#14191f','-extent',width+'x'+height,
        '-gravity','south','-splice','0x44','-font',font,'-pointsize','20','-fill','#f2f5f8','-annotate','+0+11',label,tile);
    return tile;
  });
  run('magick',['montage',...cardsOut,'-tile',cols+'x','-background','#14191f','-geometry','+8+8','-quality','93',target]);
}
function packages() {
  const bundles={images:null,mobile:null,windows:'Windows-Clock.ps1',gnome:'gnome.py'};
  for(const name of new Set(targets)){
    if(name==='mac'){
      run('python3',[path.join(here,'heic.py'),dest('frames'),dest('24h.heic'),'--first',tag(times[cover])],{stdio:'inherit'});
    }else if(name==='video'){
      const wide=W>=H;
      run('ffmpeg',['-v','error','-nostdin','-framerate',count+'/12','-pattern_type','glob','-i',dest('frames','*.jpg'),
        '-vf','fps=24,scale='+ (wide?'min(1920\\,iw):min(1080\\,ih)':'min(1080\\,iw):min(1920\\,ih)')+
        ':force_original_aspect_ratio=decrease:force_divisible_by=2:flags=lanczos,setsar=1,format=yuv420p','-an','-c:v','libx264','-crf','16','-threads','4','-movflags','+faststart',dest('day.mp4')]);
      const frames=run('ffprobe',['-v','error','-select_streams','v:0','-show_entries','stream=nb_frames','-of','csv=p=0',dest('day.mp4')]);
      check(Number(frames)===288,'Unexpected video duration');
    }else{
      const helper=bundles[name], entry=name==='gnome'?'__main__.py':helper;
      const files=['frames','manifest.json','preview.jpg','screens.jpg'];
      if(helper) {
        fs.copyFileSync(path.join(here,helper),dest(entry),fs.constants.COPYFILE_EXCL);
        const guide=name+'-setup.txt';
        const cmd='/usr/bin/python3 -I ~/.local/share/24h-dynamic-wallpaper/wallpaper.py';
        const tips=name==='gnome'?[
          'Ubuntu / GNOME · 在下载目录运行 / Run in the download folder',
          '/usr/bin/python3 -I gnome.zip',
          '解压后也可在目录中运行 / Alternatively after extraction',
          '/usr/bin/python3 -I __main__.py',
          '使用当前用户，备份原设置，启用登录自启动和深浅模式铺满。无需 sudo。',
          'Runs at login for this user, saves old settings and sets zoom for both themes. No sudo.',
          '暂停 / Pause',cmd+' --pause','继续 / Resume',cmd+' --resume',
          '恢复原壁纸 / Restore',cmd+' --restore','恢复并卸载 / Uninstall',cmd+' --uninstall'
        ]:[
          'Windows 10/11 · 解压到固定目录，在该目录打开 Windows PowerShell。',
          'Extract to a trusted permanent folder. Open Windows PowerShell in it.',
          '背景选图片，显示选填充。登录后每分钟检查本地时间，同一时段不重复换图。',
          'Choose Picture and Fill. Checks local time every minute from sign-in.',
          '启用 / Install','.\\Windows-Clock.ps1 -Install',
          '移除定时任务 / Remove before moving files','.\\Windows-Clock.ps1 -Remove',
          '只能尝试恢复原本地静态图。若脚本被策略阻止，手动选择 frames 内的图片。',
          'Restores a previous local still if possible. If policy blocks scripts, use frames manually.'
        ];
        fs.writeFileSync(dest(guide),'\uFEFF'+['24h Dynamic Wallpaper · '+wh+' · '+count+' × '+step+' min',
          '仅运行信任的脚本 / Only run scripts you trust.',...tips,''].join('\r\n'));
        files.push(entry,guide);
      }
      run('zip',['-q','-0','-r',name+'.zip',...files],{cwd:out});
      run('unzip',['-tq',name+'.zip'],{cwd:out});
    }
  }
}
try {
  const files=times.map(t=>dest('frames',tag(t)+'.jpg'));
  const poster=preview?dest('sample.jpg'):files[cover];
  const schedule=[];
  const seen=new Map();
  if(preview) render(plan[cover],poster);
  else {
    fs.mkdirSync(dest('frames'));
    for(const [i,a] of plan.entries()){
      render(a,files[i]);
      const hash=digest(files[i]);
      const row={time:clock(a.t),file:'frames/'+path.basename(files[i]),from:clock(a.left.time),to:clock(a.right.time),weight:+a.mix.toFixed(6)};
      if(seasonal) row.season=order[laneOf(a.t)];
      if(approved?.time===row.time) row.approved=true;
      if(seen.has(hash)) row.repeatOf=seen.get(hash);
      else seen.set(hash,row.time);
      check(!p.independent || !row.repeatOf,'Duplicate result '+row.time+' and '+row.repeatOf);
      schedule.push(row);
      for(const src of [a.left,a.right]) if(cache.has(src.file) && !plan.slice(i+1).some(b=>b.left.file===src.file||(b.mix&&b.right.file===src.file))){
        fs.unlinkSync(cache.get(src.file)); cache.delete(src.file);
      }
    }
    const k=seasonal?16:Math.min(count,12);
    const selected=Array.from({length:k},(_,i)=>seasonal?Math.floor(i/4)*24+i%4:Math.floor(i*count/k));
    if(!selected.includes(cover) && !seasonal) selected[Math.floor(cover*k/count)]=cover;
    const cards=selected.map(i=>({file:files[i],label:clock(times[i])+'     '+pad(i+1)+'/'+count,w:W,h:H}));
    sheet(cards,seasonal?4:W>=H?Math.min(k,3):Math.min(k,4),W>=H?492:276,W>=H?300:492,dest('preview.jpg'));
  }
  sheet(devices.map(d=>({file:poster,label:d.size.join(' x '),w:d.size[0],h:d.size[1]})),Math.min(3,devices.length),640,440,dest('screens.jpg'));
  const readback=p.clock?.style==='segmented'?JSON.parse(run(process.execPath,
    [path.join(here,'clock.mjs'),config,...(preview?['--preview']:[]),'--verify',preview?out:dest('frames')])):undefined;
  if(readback) delete readback.dir;
  const manifest={size,devices,readback,centerFillSafeRect:safe.map(x=>+x.toFixed(6)),focus,sources,cover:clock(times[cover]),preview,
    ...(preview?{}:{count,minutesPerFrame:step,distinctJPEGs:seen.size,mode,schedule})};
  saveJSON(dest('manifest.json'),manifest);
  if(!preview) packages();
  console.log(JSON.stringify({out,preview,size,files:fs.readdirSync(out),distinct:preview?1:seen.size,safe:manifest.centerFillSafeRect}));
} finally {
  fs.rmSync(temp,{recursive:true,force:true});
}
