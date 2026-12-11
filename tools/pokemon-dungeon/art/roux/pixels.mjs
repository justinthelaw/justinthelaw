// Shared by the native body cels and dialogue portraits. A dot leaves the
// pixel underneath untouched, so expressions can share one anchored head.
const colors = {
  '#':'#25130f', d:'#492418', b:'#66341f', r:'#804829', t:'#a96139',
  g:'#d28d57', s:'#dfb58d', c:'#f5dcb8', w:'#fff1d9',
  a:'#76322d', p:'#e87d71', l:'#f7aa90',
};

export function stamp(raster, rows, left=0, top=0, mirror=null) {
  for(const [y,row] of rows.entries()) for(const [x,key] of [...row].entries()) {
    if(key==='.') continue;
    const color=colors[key], column=left+x;
    if(!color) throw new Error(`Unknown Roux pixel symbol: ${key}`);
    raster.pixel(mirror===null ? column : mirror-column,top+y,color);
  }
}
