// Offline texture packing only. Never imports or executes browser/game modules.
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { Raster } from '../pixel/raster.mjs';
import { decodePng } from '../blue/native-format.mjs';
const output = new URL('../../../../games/pokemon-dungeon-reimagined/assets/roux/', import.meta.url);
const hash = bytes => createHash('sha256').update(bytes).digest('hex');
const check = process.argv.includes('--check');
if (!check) await mkdir(output, { recursive: true });
async function emit(name, bytes) {
  if (check) assert((await readFile(new URL(name, output))).equals(bytes), `Stale authored Roux texture: ${name}`);
  else await writeFile(new URL(name, output), bytes);
  return { path: name, bytes: bytes.length, sha256: hash(bytes) };
}
// Native game derivatives only. Neither the full Mini sheet nor the user's
// current profile render is distributed or required to verify an export.
const artworkNames = ['mini-cels.png', 'mini-retouch.png'];
const [sourceBytes,retouchBytes] = await Promise.all(artworkNames.map(name=>readFile(new URL(name,import.meta.url))));
const source = decodePng(sourceBytes), retouch = decodePng(retouchBytes);
assert.deepEqual([source.width,source.height],[256,200]);
assert.deepEqual([retouch.width,retouch.height],[source.width,source.height]);
// The aligned art layer preserves the Mini cels on disk. Transparent pixels
// keep the source; magenta knocks out pixels moved to another stride contour.
for(let at=0;at<retouch.data.length;at+=4){
  const alpha=retouch.data[at+3];
  if(!alpha)continue;
  assert.equal(alpha,255,'Roux retouch pixels must have hard edges');
  if(retouch.data.readUInt32BE(at)===0xff00ffff)source.data.fill(0,at,at+4);
  else retouch.data.copy(source.data,at,at,at+4);
}
function readCell(left,top,size) {
  const cell = new Raster(size,size);
  for(let row=0;row<size;row++){
    const start=((top+row)*source.width+left)*4;
    source.data.copy(cell.data,row*size*4,start,start+size*4);
  }
  return cell;
}
const bodyFrames = Array.from({length:5},(_,row)=>
  Array.from({length:8},(_,direction)=>readCell(direction*32,row*32,32)));
// A local one-pixel lift in the lower coat suggests breathing while
// keeping head, feet, silhouette and anchor identical to the resting pose.
// Both frames come from the same artwork, not independently generated poses.
function breathingFrame(rest) {
  const result = new Raster(32, 32); rest.data.copy(result.data);
  for (let y = 22; y <= 24; y++) for (let x = 8; x <= 23; x++) {
    const at = (y * 32 + x) * 4, below = at + 32 * 4;
    if (rest.data[at + 3] && rest.data[below + 3]) rest.data.copy(result.data, at, below, below + 4);
  }
  return result;
}
const rows = [bodyFrames[0], bodyFrames[0].map(breathingFrame), ...bodyFrames.slice(1)];
const atlas = new Raster(256, 232), poses = [];
for (let row = 0; row < 6; row++) for (let direction = 0; direction < 8; direction++) {
  const x = direction * 32, y = row * 32;
  atlas.paste(rows[row][direction], x, y);
  poses.push([x, y, 32, 32, -16, -28]);
}
const portraits = {};
const portraitEmotions = ['normal','happy','shocked','worried'];
for (const [index, emotion] of portraitEmotions.entries()) {
  const x = index * 40, y = 192;
  atlas.paste(readCell(x,160,40), x, y);
  portraits[emotion] = [x, y, 40, 40];
}
const directions = ['s', 'se', 'e', 'ne', 'n', 'nw', 'w', 'sw'];
const directionOffsets = [[0,1],[1,1],[1,0],[1,-1],[0,-1],[-1,-1],[-1,0],[-1,1]];
// Each tuple is [art row, ticks, forward displacement, flags]. Body and shadow
// move together on the ground. Flag2 launches a cast effect; flag1 releases the
// presentation wait before displaying an already-decided result.
// Separate marker frames let the existing presentation owner retain recovery.
const actionFrames = {
  1: [[0,4,-1,0],[4,4,1,2],[4,6,4,1],[4,4,2,0],[0,6,0,0]], // physical lunge
  2: [[0,4,-1,0],[4,4,2,2],[4,6,3,1],[0,6,0,0]], // Bite
  3: [[0,4,0,0],[4,6,0,2],[4,6,0,1],[0,8,0,0]], // Growl
  6: [[0,2,-2,0],[0,6,-3,0],[0,2,0,0]], // recoil and settle
  12: [[0,4,-1,0],[4,4,0,2],[4,6,1,1],[0,6,0,0]], // Ground actions
};
const frame = (row, direction, ticks, forward = 0, flags = 0) => {
  const [dx,dy] = directionOffsets[direction], x = dx * forward, y = dy * forward;
  return [row * 8 + direction, ticks, x, y, x, y, flags];
};
// Preserve the existing renderer's numeric selector interface. These are
// authored clips, not native animation/timing facts. The contact poses slow
// walking to a 24-tick cycle between the two counter-strides.
const animations = Array.from({ length: 28 }, (_, animation) => Array.from({ length: 8 }, (_, direction) => {
  if (animation === 0) return [frame(0, direction, 4), frame(2, direction, 8), frame(0, direction, 4), frame(3, direction, 8)];
  if (actionFrames[animation]) return actionFrames[animation].map(([row,ticks,forward,flags]) => frame(row,direction,ticks,forward,flags));
  if (animation === 5 || animation === 13) return [frame(5, direction, 24)];
  return animation === 7 ? [frame(0, direction, 48), frame(1, direction, 24)] : [frame(0, direction, 18), frame(1, direction, 18)];
}));
const alias = (animation, loop) => ({ animation, loop });
// Set0 is a head anchor, not the final status-icon position: StatusSprites
// adds its own16px lift. Keep the attachment inside each pose, including sleep.
const statusOffsets = rows.flatMap(row => row.map(cell => {
  let top=32,bottom=-1;
  for(let y=0;y<32;y++)for(let x=0;x<32;x++)if(cell.data[(y*32+x)*4+3]){
    top=Math.min(top,y);bottom=y;
  }
  // The lying pose is short enough that the standing inset could fall below it.
  return [0,Math.min(top+10,bottom)-28];
}));
const metadata = { schemaVersion: 3, speciesId: 'pokemon-roux', width: atlas.width, height: atlas.height, poses,
  statusOffsets, effectOffsetSets: [[[0, -14], [0, -22], [0, -8]]], effectOffsetIndices: poses.map(() => 0),
  animations, clips: { idle: alias(7, true), walk: alias(0, true), fly: alias(0, true), 'attack-physical': alias(1, false), 'hit-light': alias(6, false), 'rest-sleep': alias(5, true), 'bide-hold': alias(11, true), 'story-sleep': alias(13, true) }, shadowSize: 1, portraits };
const records = [await emit('pokemon-roux.png', atlas.png()), await emit('pokemon-roux.json', Buffer.from(JSON.stringify(metadata) + '\n'))];
const manifest = { schemaVersion: 2, speciesId: 'pokemon-roux',
  qualification: "Native-size Mini derivatives. Unpictured rear views are adaptations of the Mini's coat, tail and stance; no original Blue sprite or timing parity claimed.",
  reference: { name: 'Roux Mini', description: 'Chocolate-and-white Pomeranian' },
  miniReference: {
    profileSha256: 'b8f52c00d19880d2e1bc900ca831fbc822f1a0f5b46dca1ce12918c7b996fc1b',
    sheetSha256: 'ba2467027070cef0e9153bd11943c380c2dfcbe5262e4f664828613ef3389da5',
  },
  artwork: artworkNames.map((name,index)=>({
    path: 'tools/pokemon-dungeon/art/roux/' + name, sha256: hash([sourceBytes,retouchBytes][index]),
  })),
  directions, decodedBytes: atlas.width * atlas.height * 4, records };
await emit('manifest.json', Buffer.from(JSON.stringify(manifest) + '\n'));
await emit('NOTICE.txt', Buffer.from("Roux is an owner-authored fan character based on Justin Law's existing Roux Mini. The dungeon cels and story portraits use native-size derivatives of that Mini. Original Blue asset attribution is recorded separately in assets/blue/NOTICE.txt. Rebranding does not establish franchise rights or a rights-holder reuse grant.\n"));
console.log(`Roux Mini atlas ${check ? 'verified' : 'exported'}; ${atlas.width}x${atlas.height}, ${manifest.decodedBytes} decoded bytes.`);
