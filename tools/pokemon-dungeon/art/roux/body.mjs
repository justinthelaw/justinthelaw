// Original 1:1 pixel cels. Coordinates are relative to a 24px tile; each
// direction has its own outline, eye placement, ruff, feet and plume.
import { Raster } from '../pixel/raster.mjs';

const palette = {
  '#':'#1c1210', d:'#382017', b:'#572c18', r:'#8c4822', t:'#c4874b',
  g:'#eab983', c:'#ffebc6', w:'#fff8e3', p:'#eb8b83', a:'#ac4444',
};

// A dot leaves the layer underneath visible. Keep these as pixel maps,
// rather than reducing a portrait or generating the head from primitives.
const south = [
  '...##.......##',
  '..#rb#.....#br#',
  '..#rcr#####rcr#',
  '..#gwbrbrbrbwg#',
  '.#bbbrbrwrbrbbb#',
  '..#bbbbrwrrbbb#',
  '.#bbtgbcwcbgtbb#',
  '#brbd##bcb##dbbr#',
  '.#bb#w#bbb#w#bb#',
  '#brg##dtgtd##grb#',
  '.#cwgcc###ccgwc#',
  '#wgwwwcg#gcwwwgw#',
  '.#cwcw#ppp#wcwc#',
  '..#wcwwcacwwcw#',
  '.#wgcwwwwwwwcgw#',
  '...#gccwwwccg#',
  '.....cggcggc',
];
const southeast = [
  '....##.......##',
  '...#rb#.....#rb#',
  '...#rcr##.##grb#',
  '..#bwgbrb#rbwgb#',
  '..#rbbbrbrwrbbb#',
  '.#bbbbrbrcwcrbb#',
  '..#bbggbbbwbtgb#',
  '.#bbbd##bbcb###',
  '#brbb#w#bbbb#w##',
  '.#brg##dtgggd##g#',
  '#bgtwccggg###ccc#',
  '.#wcwwwcccg#gcw#',
  '..#cwccww#ppp#c#',
  '.#wgcwwwwwcacw#',
  '...#cgcwwwwwcg#',
  '.....gccwwwgg',
  '.......cggc',
];
const east = [
  '....##....#',
  '...#rb#..#b#',
  '...#rtb##rb#',
  '..#bwwbrbrbb#',
  '..#rbbrbrbrcb#',
  '..#bbbbbrbbbg#',
  '.#bbbbbbbggbb#',
  '..#bbbbbb###bb#',
  '.#bbbbbbr#w#gg##',
  '#bbbrbbtg###ccg##',
  '.#ggtgcwcggccwc#',
  '..#wcwwwwwc##p#',
  '.#gcgcwwwwcc##',
  '...#gccwwwc#',
  '.....ggccc',
  '.......cg',
];
const northeast = [
  '....##......##',
  '...#rb#....#rb#',
  '...#rrb####brr#',
  '..#brrrbrrbrrb#',
  '...#brbrrrbrbb#',
  '..#brrrrrrrrbbb#',
  '.#brrrbrbbrrrbb#',
  '..#rbbbbbbbbbbr#',
  '.#bbbbbbbbbbbbb#',
  '#brbbbbbbbbbbbgc#',
  '.#bbbbbbbbbbbww#',
  '..#bdbbbbbbgwc#',
  '...#d#bbbcwwc#',
  '.....#dbbgcc#',
  '.......#dd#',
];
const north = [
  '...##.......##',
  '..#rb#.....#br#',
  '..#rrb#####brr#',
  '..#rrrbrbrbrrr#',
  '.#brbrrrrrrrbrb#',
  '..#brrrrrrrrrb#',
  '.#rrrbrrrrrbrrr#',
  '#brbbbbbrbbbbbrr#',
  '.#bbbbbbbbbbbbb#',
  '#bbbbbbbbbbbbbbb#',
  '.#bdbbbbbbbbbdb#',
  '..#bbdbbbbbdbb#',
  '...#dbbdddbbd#',
  '.....#ddddd#',
];
const plume = [
  '....####',
  '..##wwww##',
  '.#cwwwwwwc#',
  '.#wwwwgcc#',
  '#wwcwcgwc#',
  '#wccgccg#',
  '#ccgcgg#',
  '#gggcc#',
  '.#gcc#',
  '..#g#',
  '...#',
];
const backPlume = [
  '....#####',
  '...#cwwww##',
  '..#wwwwwwgc#',
  '.#cwwwcgwwg#',
  '.#wwcgccgwwc#',
  '#wwcgwwcgcgg#',
  '.#wcgwcc#gg#',
  '.#ggcwcg#.#',
  '..#tcgg#',
  '...#tg#',
  '....##',
];

const front = [
  '....#########',
  '...#bbbbbbbbb#',
  '..#rbbbbbbbbb#',
  '.#rbdbbdbbdbbb#',
  '.#bbbccwcwwcbb#',
  '.#btgccwcwcgtb#',
  '.#gggcccgcctgg#',
  '..##tcgggtcg##',
  '...#gww#d#wwg#',
  '...#cwc#.#cwc#',
  '....###...###',
];
const quarter = [
  '......###########',
  '....##rrbbbbbbbbb#',
  '..##rrrbbbbbbbbbbb#',
  '.#brrrbbbbbbwwwwgc#',
  '#brbbbbbbbbb#cwwwwc#',
  '#bbbbbbbbdbbggcwwgg#',
  '.#dbttbbbd#ggggcgtt#',
  '.#ccg#dttd#tcgc#cwg#',
  '.#wcg#ggc##cwwc####',
  '..###.###.#cwc#',
  '...........###',
];
const side = [
  '.....######',
  '...##rrrbbb###',
  '..#rrrbbbbbbbgc#',
  '.#rrbbbbbbbbgccc#',
  '#rbbbbbbbbbcwwwcc#',
  '#bbbbbbbbbdgcwwwg#',
  '.#dbbtbbdd#ggccgt#',
  '.#gct#ddtg#tg#gcc#',
  '.#cwc#ggg##cg####',
  '..###.###.#cwc#',
  '...........###',
];
const rearQuarter = [
  '.........#######',
  '......###brrrrbb#',
  '....##rrrbbbbbbbg#',
  '..##rrrbbbbbbbbbcc#',
  '.#brrbbbbbbbbbbbcg#',
  '.#bbbbbbbbbbbbdtg#',
  '..#bbbdbbbdbb#ggc#',
  '..#gtb#dbtbbg####',
  '..#gwc#d#gwwg#',
  '...###..#cwc#',
  '.........###',
];
const rear = [
  '...###########',
  '..#bbrbbbbbrbb#',
  '..#brbbbbbbbrb#',
  '.#rrbbbbbbbbbrr#',
  '.#rbbbbbbbbbbbr#',
  '.#bbbbbbbbbbbbb#',
  '.#dbbbdbbbdbbbd#',
  '..#tbtbdddbtbt#',
  '...#gcc#d#ccg#',
  '...#cwc#.#cwc#',
  '....###...###',
];

const directions = [
  { head:south,face:[4,2],body:front,base:4,tail:plume,curl:[0,7] },
  { head:southeast,face:[7,2],body:quarter,base:1,tail:plume,curl:[0,6] },
  { head:east,face:[7,3],body:side,base:2,tail:plume,curl:[0,6] },
  { head:northeast,face:[6,2],body:rearQuarter,base:1,tail:plume,curl:[0,9] },
  { head:north,face:[4,2],body:rear,base:4,tail:backPlume,curl:[6,11] },
];

function stamp(cell,lines,left,top,mirror){
  for(const [row,line] of lines.entries())for(const [column,key] of [...line].entries()){
    if(key==='.')continue;
    const x=left+column;
    cell.pixel(4+(mirror?23-x:x),4+top+row,palette[key]);
  }
}

// The final five rows of each counter-stride are different drawings. The
// extended pair bears weight while the other pair tucks under the chest.
const strides = [
  [
    ['.#gggcccgcttgg#','..#ctggggcwcg#','..#cww#dtcwc#','..#cwc#.####','...###'],
    ['.#ggtgcgcccggg#','..#gcwcggggtc#','...#cwcgd#wwc#','....####.#cwc#','..........###'],
  ],
  [
    ['.#dbttbbbd#ggggcgtt#','#ggt#dttd##tcgc#cwg#','#cwg#ggc#..#cwc####','.###.###...#cwc#','............###'],
    ['.#dbbtbbbd#ggggcgtt#','..#ctb#dtg#tcgc#gcwc#','..#cwg#ggg#cwc#.####','...###.###cwc#','..........###'],
  ],
  [
    ['.#dbbtbbdd#ggccgt#','#gct#ddtg#tggggcc#','#cwc#ggg##ggc#cwc#','.###.###.....#cwc#','..............###'],
    ['.#dbbtbbdd#ggccgt#','..#gct#dtg#gcc#gcg#','..#cwc#gg#cwc#.#cw#','...###.##cwc#...##','.........###'],
  ],
  [
    ['..#bbbdbbbdbb#ggc#','.#gctb#dbtbbg####','.#cwc#ddt#cwc#','..###.###.#cwc#','...........###'],
    ['..#bbbdbbbdbb#ggc#','...#gtb#dtbg#ggc#','...#gwc#d#cwc###','....#cwc#.###','.....###'],
  ],
  [
    ['.#dbbbdbbbdbbbd#','..#tbtbdddbtbt#','...#gcc#d#ccg#','....###..#cwc#','..........###'],
    ['.#dbbbdbbbdbbbd#','..#tbtbdddbtbt#','...#gcc#d#ccg#','...#cwc#..###','....###'],
  ],
];

// Eyelids follow the muzzle on the three visible face angles. On attack the
// brow drops and an open mouth replaces the happy tongue.
const closedEyes = [
  ['bbbbbbbbr','###bbb###','gtgtgtgtg'],
  ['bbbbbbbbb','###bbb###','gttgggggg'],
  ['rbbb','b###','tgcc'],
];
const bite = [
  ['##gbbg##','d##bb##d','ccg##gcc','ccg##gcc','cc####cc','wc#aa#cw','wccppccw'],
  ['##gbbg##','d##bb##d','ggg##gcc','ggg##gcc','cc####cc','wc#aa#cw','wwcppccw'],
  ['##bg','d##g','ccg##','cc###','c#aap','cc##'],
];
const bed = [
  '.....############',
  '...##rrrrrrbbbbbb##',
  '..#rrbbbbbbbbbbbbbb#',
  '.#brbbbbbbbbbbbdbbg#',
  '.#bbttbbbbbdbbgcgcc#',
  '..#gccgddgggggccc##',
  '...##############',
];

export function drawBody(direction,pose){
  const index=Math.min(direction,8-direction),view=directions[index];
  const cell=new Raster(32,32);
  const paint=(rows,x,y)=>stamp(cell,rows,x,y,direction>4);
  const asleep=pose==='sleep',attack=pose==='attack';
  const step=pose==='step-a'?0:pose==='step-b'?1:-1;
  const [x,y]=view.face,[tx,ty]=view.curl;
  const headY=asleep?8:attack?y+2:step>=0?y-1:y;
  const tailY=asleep?13:ty-(step===0?1:0);
  if(index<3)paint(view.tail,tx,tailY);
  if(asleep)paint(bed,1,17);
  else if(step<0)paint(view.body,view.base,13);
  else{
    paint(view.body.slice(0,6),view.base,13);
    paint(strides[index][step],view.base,19);
  }
  paint(asleep?view.head.slice(0,15):view.head,x,headY);
  if(index>=3)paint(view.tail,tx,tailY);
  else if(asleep){
    paint(closedEyes[index],x+[4,5,8][index],headY+7);
    paint(['gcccg'],x+[6,9,10][index],headY+12);
  }else if(attack)paint(bite[index],x+[4,6,9][index],headY+7);
  return cell;
}
