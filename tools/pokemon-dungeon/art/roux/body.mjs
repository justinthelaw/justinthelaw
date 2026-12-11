// Roux-specific pixel clusters, drawn on the 32px game grid (not resized art).
import { Raster } from '../pixel/raster.mjs';

const ink='#1c1210', shade='#382017', coat='#572c18', light='#8c4822',
  tan='#c4874b', creamShade='#eab983', cream='#ffebc6', bright='#fff8e3',
  innerEar='#ac4444';
const VIEWS = [
  // S, SE, E, NE, N. The other three headings mirror matched poses.
  {head:[0,14], chest:[0,21], rump:[0,21], plume:[-6,13], paws:[-4,4,-5,5]},
  {head:[3,14], chest:[2,20], rump:[-4,21], plume:[-8,14], paws:[1,6,-6,-2]},
  {head:[4,15], chest:[4,21], rump:[-4,21], plume:[-8,14], paws:[5,7,-6,-2]},
  {head:[3,14], chest:[3,19], rump:[-2,21], plume:[-5,16], paws:[5,7,-4,1]},
  {head:[0,13], chest:[0,18], rump:[0,21], plume:[0,18], paws:[-4,4,-5,5]},
];
function segment(image,cx,cy,points,color){
  image.polygon(points.map(([x,y])=>[cx+x,cy+y]),color);
}

export function drawBody(direction,pose){
  if(direction>4){
    const right=drawBody(8-direction,pose),left=new Raster(32,32);
    for(let y=0;y<32;y++)for(let x=0;x<32;x++){
      const at=(y*32+x)*4; right.data.copy(left.data,(y*32+31-x)*4,at,at+4);
    }
    return left;
  }
  const image=new Raster(32,32), view=VIEWS[direction];
  const sleep=pose==='sleep', strike=pose==='attack', gait=pose==='step-a'?1:pose==='step-b'?-1:0;
  const rear=direction>=3, profile=direction===2;
  const [headX, headY]=view.head, cx=16+headX+(strike&&direction>0?1:0),
    cy=headY+(sleep?7:strike?3:0);
  const [rumpX,rumpY]=view.rump,[chestX,chestY]=view.chest,[plumeX,plumeY]=view.plume;
  const fur=(x,y,shape,color)=>segment(image,x,y,shape,color);
  function plume(){
    const x=16+plumeX+(direction===2?1:0), y=plumeY+(sleep?3:rear?1:0);
    fur(x,y,[[-3,1],[-2,-2],[0,-4],[3,-4],[6,-2],[6,1],[4,2],[2,1],[1,2],[2,4],[4,5],[3,7],[0,6],[-3,3]],creamShade);
    fur(x,y,[[-2,0],[0,-3],[3,-3],[5,-2],[5,0],[3,1],[2,0],[0,1],[0,3],[-1,3],[-2,2]],cream);
    fur(x,y,[[-1,-1],[1,-3],[3,-3],[4,-2],[3,-1],[1,-1],[0,1],[-1,1]],bright);
    fur(x,y,[[2,3],[3,4],[4,5],[3,7],[1,6],[0,5]],tan);
  }
  function paw(dx, y, lift, far){
    const x=16+dx+(direction===2&&lift?gait:0);
    fur(x,y-lift,[[-2,-5],[1,-5],[2,-3],[2,1],[1,2],[-2,2],[-3,1],[-3,0]],far?shade:coat);
    fur(x,y-lift,[[-2,-1],[1,-1],[2,1],[1,2],[-2,2],[-3,1]],far?creamShade:cream);
  }
  if(!rear)plume();
  const py=sleep?24:25;
  const [a,b,c,d]=view.paws;
  if(profile||direction===1||direction===3){
    paw(d,py-1,gait===1?1:0,true);
    paw(b,py-1,gait===-1?1:0,true);
  }
  image.ellipse(16+rumpX,rumpY+(sleep?3:0),profile||direction===1?6:5,sleep?3:5,shade);
  image.ellipse(16+rumpX-1,rumpY+(sleep?2:-1),profile||direction===1?5:4,sleep?2:4,coat);
  if(!sleep||rear){
    paw(c,py,gait===-1?1:0,false);
    paw(a,py,gait===1?1:0,false);
    if(!profile&&direction!==1&&direction!==3)paw(b,py,gait===-1?1:0,false);
  }
  if(!rear){
    const x=16+chestX,y=chestY+(sleep?4:strike?1:0);
    fur(x,y,[[-4,-5],[3,-5],[6,-3],[5,0],[3,3],[1,4],[-1,3],[-4,1],[-5,-1]],creamShade);
    fur(x,y,[[-3,-3],[3,-4],[5,-3],[3,0],[1,2],[-1,2],[-3,0],[-4,-1]],cream);
  }
  // Ears are part of the head silhouette, not isolated pixels.
  const earY=cy-(sleep?1:5);
  const ear=(ex,y)=>{
    fur(ex,y,[[-2,2],[-2,0],[-1,-3],[0,-3],[2,-1],[3,2],[2,4],[-2,4]],shade);
    fur(ex,y,[[-1,0],[0,-1],[1,0],[1,1],[0,2],[-1,1]],rear?light:innerEar);
  };
  if(!profile) ear(cx+(direction===1?-4:-5),earY);
  ear(cx+(profile?-2:3),earY+(direction===1?1:0));
  const face=profile?[[0,-6],[3,-5],[5,-3],[5,-1],[7,0],[7,3],[4,4],[-1,5],[-5,2],[-5,-3]]:
    [[-4,-5],[2,-6],[5,-4],[6,-1],[6,2],[3,5],[-2,5],[-6,3],[-7,0],[-6,-3]];
  fur(cx,cy,face,coat);
  fur(cx,cy,[[-4,-4],[0,-5],[3,-4],[4,-2],[1,-1],[-4,-1],[-5,-2]],light);
  if(rear){
    fur(cx,cy,[[-5,1],[-2,0],[0,2],[3,0],[5,1],[3,4],[-3,4]],shade);
    plume();
  }else{
    if(!profile){
      const blaze=direction===1?1:0;
      fur(cx+blaze,cy,[[0,-4],[1,-3],[1,-1],[0,1],[-1,0],[-1,-2]],tan);
      image.pixel(cx+blaze,cy-2,creamShade);
    }
    const snout=profile?4:direction===1?2:0;
    fur(cx+snout,cy,[[-3,1],[-1,0],[2,0],[3,1],[3,3],[1,4],[-2,4],[-4,3]],creamShade);
    fur(cx+snout,cy,[[-2,2],[0,1],[2,2],[2,3],[-2,3],[-3,3]],cream);
    for(const x of profile?[cx+2]:[cx-3,cx+(direction===1?4:3)]){
      if(sleep){image.pixel(x,cy+1,ink);image.pixel(x+1,cy+1,ink);}
      else{
        image.pixel(x,cy-2,bright);
        image.pixel(x,cy-1,ink);image.pixel(x+1,cy-1,ink);image.pixel(x,cy,ink);
      }
    }
    image.pixel(cx+snout,cy+1,ink);
    if(strike)image.pixel(cx+snout+1,cy+3,ink);
  }
  // One native-size outline; no semitransparent fringe or resampling.
  const outlined=new Raster(32,32);
  for(let y=1;y<31;y++)for(let x=1;x<31;x++){
    const i=(y*32+x)*4;
    if(y>27)continue;
    if(image.data[i+3]&&y<27)image.data.copy(outlined.data,i,i,i+4);
    else if([-128,-4,4,128].some(offset=>image.data[i+3+offset]))outlined.pixel(x,y,ink);
  }
  return outlined;
}
