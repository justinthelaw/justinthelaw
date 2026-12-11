// Original integer-grid artwork. Each authored facing stays at tile scale;
// the opposite three diagonal/side headings use the corresponding mirror.
import { Raster } from '../pixel/raster.mjs';
import { stamp } from './pixels.mjs';

const south = [
  '....##........##',
  '...#rb#......#br#',
  '...#rgr######rgr#',
  '..#rbrbbrwbbrrbr#',
  '..#brrbbrcbrbrbb#',
  '.#brbbbrbsrbbbrbb#',
  '##brr##bbbrb##rrb#',
  '#cbbr#w#btb#w#rbb#',
  '#wcbbr##gsg##rbb#',
  '#cc#tgscc##ccsgt#',
  '#ss#scwccscwccs#',
  '.###cwwc#p#cwwcc#',
  '..#scccccccwcsc#',
  '..#bscccccccs#',
  '...#bsccsccs#',
  '...#cc#d#cc#',
  '...#cc#.#cc#',
  '....##...##',
];

const southeast = [
  '....####.....##...##',
  '..##wccc#...#rb###rb#',
  '.#wwcssc#..#rbrbwbrrb#',
  '#cwwsccc###rbbrbcrbbr#',
  '#cwsccs#brrbbrrsrbbbbb#',
  '#ccsc##brrb#dbbr##dbbr#',
  '#cws#brbbb#w#grrb#wdb#',
  '#cs#brbbbd##btgrr##rg#',
  '.#s#rbbbdgcssgg##gscc#',
  '.###brbbbscccssssccc#',
  '...#brbbscwcccs#pcc#',
  '..#rbbbsccwcccc####',
  '..#rbbd#sccscscc#',
  '..#bbd#sscscc###',
  '...#bd#bcc##cc#',
  '...#ss#.##.#cc#',
  '...#cc#....####',
  '....###',
];

const east = [
  '....###........##',
  '...#wcc#.....##br#',
  '..#cwssc#...#brrr#',
  '.#cwwccs#..#rbrrbr#',
  '.#ccss#rr##brbbrcb#',
  '#ccs#rrbbbrbbbbgsb#',
  '#cs#rbbbbbrb#dbgrb#',
  '.###rbbbbrrr#w#rgt#',
  '..#brbbbrb#db#dt##',
  '..#rbbbbgdcsccscc#',
  '.#rbbbbbscwccs#p#',
  '.#rbbbdsccwccc##',
  '..#rbbdswcsccs#',
  '..#bbd#scccs##',
  '...#bs#dsc#cc#',
  '...#sc#.##.#c#',
  '...###....###',
];

const northeast = [
  '............##...##',
  '...........#rb###rb#',
  '....###...#rgrrbrgr#',
  '..##wcc#.#brrrrrbrb#',
  '.#cwccss##bbrrrrrbb#',
  '#cwwscs#bbrbbbbbbbb#',
  '#cwcss#rrbbbbrbbbbb#',
  '#ccc##rrbbbbbdrrbb#',
  '#ss#rbbbbbbbdbbtbc#',
  '.###rbbbbbbdbbtscs#',
  '..#rbbbbbbdbbtccwc#',
  '.#rbbbbbbdbbtccws#',
  '.#rbbbbbddbscccs#',
  '..#bbbbdb#scss##',
  '...#bd#dcc##cc#',
  '...#ss#.##.###',
  '...#cc#',
  '....###',
];

const north = [
  '...##......##',
  '..#rb#....#br#',
  '..#rbr####rbr#',
  '..#brrrrrrrrb#',
  '.#brrbrbrrrrb#',
  '.#brbbbbbbbrbb#',
  '#bbbbbbrbbbbbrr#',
  '.#bbbbbbbbbbbb#',
  '.#bbbb####bbbb#',
  '.#rbb#cwwc#bbd#',
  '..#b#cwwwcs#bd#',
  '..#b#cwwcss#b#',
  '.#rb#ccss#bdd#',
  '.#rbd#sss#bdd#',
  '..#bbd###dbbd#',
  '...#bd#d#db#',
  '...#cc#.#cc#',
  '....##...##',
];

// The last rows are the two counter-strides. Starting the chest one pixel
// higher in a stride frees a row for the planted paw without moving the cell.
const walk = [
  [
    ['...#bscscccsc#','...#cc#db#cs#','..#cc#..#csc#','..###...####','........##'],
    ['...#bsccsccs#','...#cs#db#cc#','...#csc#..#cc#','...####...###','....##'],
  ],
  [
    ['..#bbd#sscscc###','...#bds#bcc#scc#','..#ss#..##.#cc#','..###.......####','.............##'],
    ['..#bbd#sscscc###','....#bd#bcc##cc#','....#sc##cc#..##','.....###csc#','.........###'],
  ],
  [
    ['..#bbd#scccs##','...#bs#dsc#cc#','..#sc#.##.#cc#','..###......###','............##'],
    ['..#bbd#scccs##','....#bs#d#cc##','....#sc##csc#','.....###.###','..........##'],
  ],
  [
    ['..#bbbbdb#scss##','..#bd#dcc##cc#','..#ss#.##.###','..#cc#','...###'],
    ['..#bbbbdb#scss##','....#bd#dcc##cc#','....#sc#csc####','.....###.###','..........##'],
  ],
  [
    ['..#bbd###dbbd#','...#bd#d#dbs#','..#scc#.#cc#','..####...##','...##'],
    ['..#bbd###dbbd#','...#bds#d#db#','...#cc#.#ccs#','....##..####','.........##'],
  ],
];

const sleep = [
  [
    '.....###.....##',
    '..###brb#####br##',
    '.#cc#rbrbbwbrbrb#',
    '#cws#brbbbcrbbbrb#',
    '#css#bb##bb##bbb#',
    '#ss#gggss###ssggs#',
    '.###scwccccsccwcc#',
    '..#scccwccccwcsc#',
    '...###sscccs###',
    '......#####',
  ],
  [
    '....####.....##...##',
    '..##wccc#...#rb###rb#',
    '.#cwwcss####brrbwrbr#',
    '#cwwccs#brbbbrbcrbbr#',
    '#ccss#brbbbb##bs##br#',
    '.#s##rbbbbggssgg##t#',
    '..##rbbbbsccwccsssc#',
    '...#bbbdscwwcccccc#',
    '....#bccs#scccs###',
    '.....####.#####',
  ],
  [
    '....###........##',
    '...#wcc#.....##rb#',
    '..#cwcss#####brbrb#',
    '.#cwwcs#brbrbbrbcrb#',
    '#ccs##rrbbbrbb##gr#',
    '#ss#rbbbbbbrgscc##',
    '.###rbbbbbbdsccscc#',
    '..#rbbbbbdscccss##',
    '...#bbcss##ccss#',
    '....#####..####',
  ],
  [
    '....###.......##...##',
    '..##wcc#.....#rb###rb#',
    '.#cwcsss#####brrrrrrb#',
    '#cwwcs#brbbrrbbbbbbbrb#',
    '#ccss#rrbbbbbbbrbbbbb#',
    '#sss#rbbbbbbbbbbbbbbg#',
    '.###rbbbbbbbbbbdbbbcs#',
    '..#rbbbbbbdbbbbbbscc#',
    '...#bbcss###sscs###',
    '....#####...####',
  ],
  [
    '...##......##',
    '..#rb#....#br#',
    '..#rbr####rbr#',
    '.#brrrrrrrrrrb#',
    '#brbbbbbbbbbrbb#',
    '#rbbbb####bbbbd#',
    '.#rbb#cwwc#bbd#',
    '..#b#cwcss#bd#',
    '...#b#sss#bd#',
    '....##ccc###',
  ],
];

const resting = [south,southeast,east,northeast,north];
const left = [6,1,2,2,8];
// A bite compresses the head into its shoulders. Only the three headings
// with visible eyes and jaws need a facial patch; the rear poses just lean.
const bite = [
  { left:6, top:6, rows:['ggs###sgg','ss####sss','sc#p#ccss','cwc##wccs'] },
  { left:14, top:6, rows:['gg###t#','sc###c#','cc#pcc#','wc####'] },
  { left:13, top:6, rows:['sg###','c###c#','c#pc#','ccc##'] },
];

export function drawBody(direction, pose) {
  const view = Math.min(direction,8-direction);
  const cel = new Raster(32,32);
  const mirror = direction>4 ? 31 : null;
  const body = resting[view], x = left[view];
  // Feet end on row 27. The atlas uses the same -16,-28 anchor as before.
  if (pose==='sleep') {
    stamp(cel,sleep[view],x,28-sleep[view].length,mirror);
  } else if (pose==='attack') {
    const lean = [body[0], ...body.slice(2)];
    const y = 28-lean.length;
    stamp(cel,lean,x,y,mirror);
    const face = bite[view];
    if (face) stamp(cel,face.rows,x+face.left,y+face.top,mirror);
  } else {
    const stride = pose==='step-a' ? 0 : pose==='step-b' ? 1 : null;
    const lines = stride===null ? body : [...body.slice(0,-4),...walk[view][stride]];
    stamp(cel,lines,x,28-lines.length,mirror);
  }
  return cel;
}
