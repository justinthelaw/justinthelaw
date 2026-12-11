// Offline title composition, using the existing Blue title and ribbon mask.
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFile, writeFile } from 'node:fs/promises';
import { decodePng } from '../blue/native-format.mjs';
import { Raster } from '../pixel/raster.mjs';

const output=new URL('../../../../games/pokemon-dungeon-reimagined/assets/roux/',import.meta.url);
const check=process.argv.includes('--check');
const hash=bytes=>createHash('sha256').update(bytes).digest('hex');
const sources=[
  {path:'assets/blue/scenery/title.png',sha256:'b5738dc72ac726b8953dcea5eb065f1fbcfa34986865d5337ffb1c8f2f2b4f1b',role:'Pinned North American Blue title export; all pixels outside the ribbon remain intact.'},
  {path:'assets/blue/menu-logo.png',sha256:'9b17b2a15b2728a9748f0fcf7688da30fa155aed32cd296f91ee288f72c1fc27',role:'Flat blue menu export isolates the native edition-ribbon shape.'},
];
const [title,maskSource]=await Promise.all(sources.map(async record=>{
  const bytes=await readFile(new URL(`../${record.path}`,new URL('../',output)));
  assert.equal(hash(bytes),record.sha256,record.path);
  const image=decodePng(bytes);
  assert.deepEqual([image.width,image.height],[256,192]);
  return image;
}));
const W=256,H=192;
const bg=maskSource.data.readUInt32BE((191*W+2)*4);
const mask=new Uint8Array(W*H),pending=[142*W+52];
while(pending.length){
  const i=pending.pop(),x=i%W,y=Math.floor(i/W);
  if(x<=0||x>=W-1||y<109||y>150||mask[i]||maskSource.data.readUInt32BE(i*4)===bg)continue;
  mask[i]=1;pending.push(i-1,i+1,i-W,i+W);
}
assert.equal(mask.reduce((count,value)=>count+value,0),4726,'The native ribbon component changed');
// Some counters in the old lettering have the same RGB as the flat
// backdrop. Fill enclosed holes so none of those letter shapes survive.
const exterior=new Uint8Array(W*H);
pending.push(0);
while(pending.length){
  const i=pending.pop(),x=i%W,y=Math.floor(i/W);
  if(mask[i]||exterior[i])continue;
  exterior[i]=1;
  if(x>0)pending.push(i-1);
  if(x<W-1)pending.push(i+1);
  if(y>0)pending.push(i-W);
  if(y<H-1)pending.push(i+W);
}
for(let i=0;i<mask.length;i++)mask[i]=1-exterior[i];
const ribbonPixels=mask.reduce((count,value)=>count+value,0);
const image=new Raster(W,H);
image.paste(title,0,0);
const isEdge=(i,step)=>[-1,1,-W,W].some(delta=>!mask[i+delta*step]);
const inset=(i,pixels)=>Boolean(mask[i])&&!Array.from({length:pixels},(_,index)=>index+1).some(step=>isEdge(i,step));
for(let i=0;i<mask.length;i++){
  if(!mask[i])continue;
  const x=i%W,y=Math.floor(i/W);
  const color=isEdge(i,1)?'#fbfbfb':!inset(i,2)?'#bc8754':!inset(i,3)?'#572c18':'#794626';
  image.pixel(x,y,color);
}
const alphabet = {
  A:['01110','11011','11011','11111','11011','11011','11011'],
  D:['11110','11011','11011','11011','11011','11011','11110'],
  E:['11111','11000','11000','11110','11000','11000','11111'],
  N:['11011','11011','11111','11111','11111','11011','11011'],
  O:['01110','11011','11011','11011','11011','11011','01110'],
  R:['11110','11011','11011','11110','11110','11011','11011'],
  S:['01111','11000','11000','01110','00011','00011','11110'],
  T:['11111','01110','00100','00100','00100','00100','00100'],
  U:['11011','11011','11011','11011','11011','11011','01110'],
  V:['11011','11011','11011','11011','11011','01010','00100'],
  X:['11011','11011','01010','00100','01010','11011','11011'],
  "'":['11','11','10','00','00','00','00'],
  ' ':['000','000','000','000','000','000','000'],
};

// Each white glyph follows the ribbon's arc; the outer edge stays native.
const label="ROUX'S ADVENTURE";
const glyphs=[...label].map(letter=>alphabet[letter]);
const column=x=>Math.round(x*1.75);
const advance=glyph=>column(glyph[0].length)+1;
let x=137-Math.floor((glyphs.reduce((sum,glyph)=>sum+advance(glyph),0)-1)/2);
for(const glyph of glyphs){
  const pixels=[];
  for(let row=0;row<glyph.length;row++)for(let col=0;col<glyph[row].length;col++){
    if(glyph[row][col]!=='1')continue;
    for(let px=column(col);px<column(col+1);px++)for(let py=Math.round(1.5*row);py<Math.round(1.5*(row+1));py++){
      pixels.push([x+px,py]);
    }
  }
  const center=x+glyph[0].length, ideal=115+Math.round((center-129)**2/390);
  const y=[0,-1,1,-2,2,-3,3,-4,4].map(offset=>ideal+offset)
    .find(top=>pixels.every(([px,py])=>inset((top+py)*W+px,1)));
  assert(y!==undefined,'Title glyph escaped the native ribbon');
  for(const [px,py] of pixels)if(inset((y+py+1)*W+px,2))image.pixel(px,y+py+1,'#382017');
  for(const [px,py] of pixels)image.pixel(px,y+py,'#fff8e3');
  x+=advance(glyph);
}
// The badge's curled tip holds a paw instead of the Blue water mark.
image.ellipse(51,140,4,2,'#ffebc6');
for(const [px,py] of [[46,136],[49,134],[53,134],[56,136]])image.ellipse(px,py,1.25,1.25,'#ffebc6');

async function emit(path,bytes){
  if(check)assert((await readFile(new URL(path,output))).equals(bytes),`Stale authored menu asset: ${path}`);
  else await writeFile(new URL(path,output),bytes);
  return {path,bytes:bytes.length,sha256:hash(bytes)};
}
const bytes=image.png(),decoded=decodePng(bytes);
assert(decoded.data.equals(image.data),'PNG roundtrip changed authored pixels');
assert(bytes.length<32768,'Title exceeds its per-image budget');
const record={...await emit('menu-title.png',bytes),width:W,height:H,decodedSha256:hash(image.data)};
const manifest={schemaVersion:1,profile:'roux-authored-menu-v1',sources,
  qualification:'Blue title reconstruction outside the original ribbon; new lettering and colors inside. Red is a reference, not a pixel donor.',
  composition:{ribbonPixels,ribbonRows:[109,150],bottomScene:'assets/blue/scenery/tiny-woods-entry.png',hero:'pokemon-roux',heroDirection:'sw',heroScale:2},
  records:[record]};
await emit('menu-manifest.json',Buffer.from(JSON.stringify(manifest,null,2)+'\n'));
await emit('menu-NOTICE.txt',Buffer.from('Roux edition lettering and colors are authored fan adaptations in the original Blue title ribbon. Original game artwork: Nintendo / The Pokemon Company / Chunsoft. Source and qualifications: tools/pokemon-dungeon/reference/roux-menu.md and menu-manifest.json. Public artwork and attribution do not establish a publisher reuse grant. Roux character attribution is recorded separately in NOTICE.txt.\n'));
console.log(`Roux title ${check?'verified':'exported'}: ${record.bytes} bytes.`);
