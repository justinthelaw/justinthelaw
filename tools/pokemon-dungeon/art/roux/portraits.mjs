// Original 40px faces, drawn from the approved coastal title Roux.
// All expressions share the same silhouette and transparent margins.
import { Raster } from '../pixel/raster.mjs';
import { stamp } from './pixels.mjs';

const normal = [
  '',
  '',
  '',
  '',
  '.........#......................###',
  '......###b##.................###bbb#',
  '......#bbbbb#...............##bbdbb##',
  '.....#bddddbb..............##bdddpdb#',
  '.....#bdpppdb#....######..##bddplddb#',
  '....#bdpllppbb###rrrrrrs###bbdplldb#',
  '.....#bdpllpdbbbbrrrrtwsbbbbdpllddb#',
  '.....#bdpppppdbbrrttwwwtrbbddddpdbb#',
  '......#bdddbrrrrttttwwstttrrrbbdbb#',
  '......#bbbrrrrtttttwwwstttttrrbbbb#',
  '......#brrrrtttttttwwwsrrrtrrrrrb#',
  '......#brttttrrrrrswwssrrrrrrrrrb#',
  '......#brrttrrrrrrrwwsrrrrrrgrrrrb#',
  '......#brrrtgggrdrrwssrrrrggggdrrb#',
  '.....#brrbrggggggdrssrrrrdggggggbrb#',
  '....#bbrbrdgg###gddsrrrrddg###ggdbbb##',
  '...####bbdgg#ww##dddrrrddg#ww##gdd##',
  '.....#bdddg#www###ddrbbdg#www##gddd##',
  '....bbddddggdw####dggggdg#dw###gdddd#',
  '..###dddddsgdd###dc#g#ggs#dd##ggddbb##',
  '.....dddscwgg#d#gs#rrr##gg##dgcccddd',
  '....dbsswwwwwgwwscs#r##sccwwwwwcccss#',
  '...#ssccwwwwwwwgc#cww#wsc#cwwwwwcccc#',
  '..#####sccwwwwwwc#www#ww##wwwccsccs###',
  '.....#sswwwwwwwwc########cwwwcsssssss',
  '....sscccccwwwwwww###w###wwwwsssss##',
  '...####bsswcwwwwwwwwwwwwwwcccccccss#',
  '.......#sscccccwwwwwwwwwwccccccs####',
  '.......#ssccccccwwwwwwcccccccccs#',
  '.......#sssssccccwwwwwccccssssss#',
  '.......#####ssccwcccwcccccs######',
  '............#sssscccccsssss#',
  '............####scssscs#####',
  '................#s####s#',
  '.................#....#',
  '',
];

// Expression-only overlays: brow, eyelids and muzzle. Dots keep the base.
const expressions = {
  happy: { left:16, top:25, rows:[
    '.s......gg',
    '#ss##.#.s.g',
    '#.ss#.##',
    'w..aaaaa.w',
    '..w.ppp.w',
    '....ppa',
    '....###',
  ] },
  shocked: { left:9, top:15, rows:[
    '...................g',
    '...ggg...........gg.gg',
    '..g...gg........dd...gd',
    '.g.dd#dd.........dd#d..d',
    'd.d#.ww#.........#.ww#d',
    '.dd...w.............w',
    '...#..w..........#..w.#',
    '..###............##',
    '...##............##..#',
    '.....#.#...........#',
    '',
    '........c...w...c',
    '........c..#.#.cc',
    '........ccc..a.c',
    '.........c.aaaa',
    '..........#app#',
    '..........#ppp#',
    '...........###',
  ] },
  worried: { left:9, top:16, rows:[
    '.....d.g..........gdd',
    '..ddddggg.......g.....d',
    '.d....................d',
    'd...gggd............g',
    '....##.d..........##.g',
    '.dg#ss...........#ss',
    '..#sss...........sss..#',
    '...#s............#s..#',
    '.....#.#...........###',
    '',
    '........c...w...c',
    '........c...w..cc',
    '........cccaaacc',
    '.........caaaaaw',
    '..........a..aaa',
  ] },
};

export const portraitEmotions = ['normal','happy','shocked','worried'];

export function drawPortrait(emotion) {
  const portrait = new Raster(40,40);
  stamp(portrait,normal);
  const expression=expressions[emotion];
  if(expression) stamp(portrait,expression.rows,expression.left,expression.top);
  return portrait;
}
