// Offline texture packing only. Never imports or executes browser/game modules.
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { Raster } from '../pixel/raster.mjs';
import { drawBody } from './body.mjs';
import { drawPortrait, portraitEmotions } from './portraits.mjs';
const output = new URL('../../../../games/pokemon-dungeon-reimagined/assets/roux/', import.meta.url);
const hash = bytes => createHash('sha256').update(bytes).digest('hex');
const check = process.argv.includes('--check');
if (!check) await mkdir(output, { recursive: true });
async function emit(name, bytes) {
  if (check) assert((await readFile(new URL(name, output))).equals(bytes), `Stale authored Roux texture: ${name}`);
  else await writeFile(new URL(name, output), bytes);
  return { path: name, bytes: bytes.length, sha256: hash(bytes) };
}
const bodyFrames = ['rest','step-a','step-b','attack','sleep'].map(pose =>
  Array.from({length:8},(_,direction)=>drawBody(direction,pose)));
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
for (const [index, emotion] of portraitEmotions.entries()) {
  const x = index * 40, y = 192;
  atlas.paste(drawPortrait(emotion), x, y);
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
const sourcePath = 'tools/pokemon-dungeon/art/roux/';
const artwork = await Promise.all(['body.mjs','portraits.mjs','pixels.mjs'].map(async name => ({
  path: sourcePath + name,
  sha256: hash(await readFile(new URL(name, import.meta.url))),
})));
const manifest = { schemaVersion: 2, speciesId: 'pokemon-roux',
  qualification: 'Original body and portrait cels drawn at native resolution after the approved coastal title. No original Blue sprite or timing parity claimed.',
  reference: { petId: 'pet_6acc6b6df5e48191b8f7acf7533d6f15', name: 'Roux', description: 'Chocolate-and-white Pomeranian', sha256: 'ba2467027070cef0e9153bd11943c380c2dfcbe5262e4f664828613ef3389da5' },
  titleReference: { path: sourcePath + 'coast.png', sha256: '0c609b5343099cd6c5d1794cc1bc205bb454b9dacf25d7dd73b1e89ee8b756db' },
  artwork, directions, decodedBytes: atlas.width * atlas.height * 4, records };
await emit('manifest.json', Buffer.from(JSON.stringify(manifest) + '\n'));
await emit('NOTICE.txt', Buffer.from("Roux is an owner-authored fan character based on Justin Law's Roux Work Pet. Dungeon poses and story portraits were drawn at native resolution from the approved coastal title illustration. Original Blue asset attribution is recorded separately in assets/blue/NOTICE.txt. Rebranding does not establish franchise rights or a rights-holder reuse grant.\n"));
console.log(`Roux authored atlas ${check ? 'verified' : 'exported'}; ${atlas.width}x${atlas.height}, ${manifest.decodedBytes} decoded bytes.`);
