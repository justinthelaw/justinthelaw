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
// Counters in the original lettering use the backdrop color. Fill those
// holes without changing the silhouette of the curl or either ribbon end.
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
const center=x=>121+(x-135)**2/525;
const edge=(i,step)=>[-1,1,-W,W].some(delta=>!mask[i+delta*step]);
for(let i=0;i<mask.length;i++){
  if(!mask[i])continue;
  const x=i%W,y=Math.floor(i/W),dy=y-center(x);
  const color=edge(i,1)?'#ffffff':edge(i,2)?'#372041':edge(i,3)?
    (dy<0?'#ffcc58':'#d87723'):dy<-6?'#b45625':dy<0?'#993c21':dy<7?'#74201d':'#50182a';
  image.pixel(x,y,color);
}

// Wide counters, separate strokes and a shared baseline keep the subtitle
// legible at 1x. Slant each letter with the ribbon rather than skewing rows.
const font={
  R:['11111110','11111111','11000011','11000011','11000011','11111110','11111000','11011100','11001110','11000111','11000011'],
  O:['01111110','11111111','11000011','11000011','11000011','11000011','11000011','11000011','11000011','11111111','01111110'],
  U:['11000011','11000011','11000011','11000011','11000011','11000011','11000011','11000011','11000011','11111111','01111110'],
  X:['11000011','11000011','11100111','01100110','00111100','00111100','00111100','01100110','11100111','11000011','11000011'],
  S:['0111111','1111111','1100000','1100000','1111000','0111110','0000111','0000011','0000011','1111111','1111110'],
  A:['00111100','01111110','01100110','11100111','11000011','11000011','11111111','11111111','11000011','11000011','11000011'],
  D:['11111100','11111110','11000111','11000011','11000011','11000011','11000011','11000011','11000111','11111110','11111100'],
  V:['11000011','11000011','11000011','11000011','11000011','01100110','01100110','01100110','00111100','00111100','00011000'],
  E:['1111111','1111111','1100000','1100000','1111110','1111110','1100000','1100000','1100000','1111111','1111111'],
  N:['11000011','11100011','11100011','11110011','11011011','11011011','11001111','11000111','11000111','11000011','11000011'],
  T:['11111111','11111111','00011000','00011000','00011000','00011000','00011000','00011000','00011000','00011000','00011000'],
  "'":['111','111','011','110','100'],
};
const letters=[..."ROUX'S ADVENTURE"];
const advance=letter=>letter===' '?6:font[letter][0].length+("ROUXAT'".includes(letter)?3:2);
const total=letters.reduce((sum,letter)=>sum+advance(letter),0)-2;
let pen=137-Math.floor(total/2);
const ink=[];
for(const letter of letters){
  if(letter!==' '){
    const glyph=font[letter];
    for(let row=0;row<15;row++){
      const pixels=glyph[Math.floor(row*11/15)];if(!pixels)continue;
      for(let col=0;col<pixels.length;col++){
        if(pixels[col]!=='1')continue;
        const x=pen+col+Math.round((7-row)*(pen-133)/330);
        const y=Math.round(center(x))+row-7;
        assert(mask[y*W+x]&&!edge(y*W+x,1),'Title letter escaped the ribbon');
        ink.push([x,y,row]);
        if(letter!=="'"){
          assert(mask[y*W+x+1]&&!edge(y*W+x+1,1),'Title bold stroke escaped the ribbon');
          ink.push([x+1,y,row]);
        }
      }
    }
  }
  pen+=advance(letter);
}
for(const [x,y] of ink)image.pixel(x,y+1,'#3c1021');
for(const [x,y,row] of ink)image.pixel(x,y,row<10?'#fffdee':'#ffe6a0');
// Four toes and one heart-shaped pad at the rolled end.
for(const [x,y] of [[45,136],[48,133],[52,133],[55,136]])image.ellipse(x,y,1,1.5,'#ffdc73');
image.ellipse(50,140,3,3,'#ffdc73');
image.ellipse(48,141,2,2,'#ffdc73');
image.ellipse(52,141,2,2,'#ffdc73');

async function emit(path,bytes){
  if(check)assert((await readFile(new URL(path,output))).equals(bytes),`Stale authored menu asset: ${path}`);
  else await writeFile(new URL(path,output),bytes);
  return {path,bytes:bytes.length,sha256:hash(bytes)};
}
// The original illustration already reserves its left third for file choices.
// Sample its indexed 2x master at pixel centers; no browser scaling or filters.
const source=await readFile(new URL('coast.png',import.meta.url));
assert.equal(hash(source),'0c609b5343099cd6c5d1794cc1bc205bb454b9dacf25d7dd73b1e89ee8b756db');
const master=decodePng(source),coast=new Raster(W,H);
assert.deepEqual([master.width,master.height],[W*2,H*2]);
for(let y=0;y<H;y++)for(let x=0;x<W;x++){
  const at=((y*2+1)*master.width+x*2+1)*4;
  master.data.copy(coast.data,(y*W+x)*4,at,at+4);
}
sources.push({path:'tools/pokemon-dungeon/art/roux/coast.png',sha256:hash(source),
  generatedSha256:'5072e1a4da7dd5e704b1493c16a0b08a1528fc1094f6c6061cfbf6eb2c3c22f6',
  role:'Original Roux coastal illustration; 512x384 indexed master. See reference/roux-menu.md.'});
const records=[];
for(const [name,canvas] of [['menu-title.png',image],['menu-coast.png',coast]]){
  const bytes=canvas.png(),decoded=decodePng(bytes);
  assert(decoded.data.equals(canvas.data),'PNG roundtrip changed authored pixels');
  assert(bytes.length<32768,'Menu exceeds its per-image budget');
  records.push({...await emit(name,bytes),width:W,height:H,decodedSha256:hash(canvas.data)});
}
const manifest={schemaVersion:1,profile:'roux-authored-menu-v1',sources,
  qualification:'Existing Blue title outside the edition ribbon. New lettering, colors and coastal illustration. Red is only a reference.',
  composition:{ribbonPixels,ribbonRows:[109,150],bottomScene:'menu-coast.png',hero:'pokemon-roux'},
  records};
await emit('menu-manifest.json',Buffer.from(JSON.stringify(manifest,null,2)+'\n'));
await emit('menu-NOTICE.txt',Buffer.from("Roux edition lettering and coastal character art are fan adaptations. Original Roux illustration generated from Justin Law's approved pet reference. Original game artwork: Nintendo / The Pokemon Company / Chunsoft. Source and qualifications: tools/pokemon-dungeon/reference/roux-menu.md and menu-manifest.json. Public artwork and attribution do not establish a publisher reuse grant. Roux character attribution is recorded separately in NOTICE.txt.\n"));
console.log('Roux title and coastal menu '+(check?'verified':'exported')+'.');
