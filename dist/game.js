'use strict';
const el=id=>document.getElementById(id), board=el('board'), ctx=board.getContext('2d');
const files='ABCDEFGHIJKLMNOP', columns=files.length, ranks=8, cells=columns*ranks;
const boardWidth=columns*100, boardHeight=ranks*100;
// Stable lineup slots distinguish all copies of the same piece.
const piecePalettes=[
 ['#ec1752','#b72c35','#f35c36','#c02863','#ef5083','#d34628','#b33c64','#a92047','#f06a45','#ce1965','#dd3829','#e66479','#ae4935','#d35542'],
 ['#167daf','#385eac','#508ed5','#14889e','#668fb9','#346e9d','#596eb4','#28548b','#009eb2','#296ccd','#7286cb','#32868b','#4878b4','#385da1']
];
const grassTiles=makeTerrainAtlas(true,columns,ranks);
const stoneTiles=makeTerrainAtlas(false,columns,ranks);
const landscape=createLandscape(el('landscape'),grassTiles,stoneTiles);
const landscapeMotion=matchMedia('(prefers-reduced-motion: reduce)');
const paletteIndex=kind=>kind==='Dragon'?0:1;
const armyColor=side=>reserves[side].kind==='Dragon'?'Red':'Blue';
const orth=[[1,0],[-1,0],[0,1],[0,-1]], diag=[[1,1],[-1,1],[1,-1],[-1,-1]];
const allDirections=[...orth,...diag];
const address=i=>files[i%columns]+(ranks-Math.floor(i/columns));
const pos=(x,y)=>x>=0&&x<columns&&y>=0&&y<ranks?y*columns+x:-1;
let units,chosen,winner,focus=58,keyboard=false;
let turn,feedback,animations,preview,aiThinkAt,endAt;
const unitAt=(i,pieces=units)=>pieces.find(u=>u.at===i);
function moves(u,pieces=units){
 const found=[];
 const directions=u.kind==='Dragon'?diag:allDirections;
 const limit=u.kind==='Dragon'?3:2;
 for(const [dx,dy] of directions){
  for(let step=1;step<=limit;step++){
   const at=pos(u.at%columns+dx*step,Math.floor(u.at/columns)+dy*step);
   if(at<0)break;
   const other=unitAt(at,pieces);
   if(!other||other.side!==u.side)found.push(at);
   if(other)break;
  }
 }
 return found;
}
function afterMove(pieces,u,at){
 const other=unitAt(at,pieces);
 const next=pieces.filter(v=>v!==u&&v!==other);
 next.push({...u,at});
 return next;
}
function homeSquares(side){
 return Array.from({length:columns*3},(_,i)=>i+(side===0?columns*(ranks-3):0));
}
function dealArmy(side,kind){
 const back=side===0?ranks-1:0,forward=side===0?-1:1;
 const at=(file,depth)=>pos(side===0?file:columns-1-file,back+forward*depth);
 const colors=piecePalettes[paletteIndex(kind)];
 const rowWidth=kind==='Knight'?colors.length:7;
 const firstFile=Math.floor((columns-rowWidth)/2);
 return colors.map((ink,i)=>({
  kind,side,ink,hasRecruited:false,at:at(firstFile+i%rowWidth,Math.floor(i/rowWidth))
 }));
}
let reserves=[],newArrivals=[];
function earnsReinforcements(unit,to){
 const rank=unit.side===0?0:ranks-1;
 return !unit.hasRecruited && Math.floor(unit.at/columns)!==rank && Math.floor(to/columns)===rank;
}
function reinforcementInk(side){
 const used=new Set(units.filter(u=>u.side===side).map(u=>u.ink));
 const palette=piecePalettes[paletteIndex(reserves[side].kind)];
 for(let offset=0;;offset++){
  for(const color of palette){
   const value=(parseInt(color.slice(1),16)+offset*257)&0xffffff;
   const ink='#'+value.toString(16).padStart(6,'0');
   if(!used.has(ink))return ink;
  }
 }
}
function deployReserves(){
 for(const side of [0,1]){
  if(!reserves[side].count)continue;
  const home=homeSquares(side),kind=reserves[side].kind;
  while(reserves[side].count){
   const squares=home.filter(i=>!unitAt(i));
   if(!squares.length)break;
   const at=squares[Math.floor(Math.random()*squares.length)];
   const unit={at,side,kind,ink:reinforcementInk(side),hasRecruited:false};
   units.push(unit);newArrivals.push({unit,until:performance.now()+1000});
   reserves[side].count--;
  }
 }
}
function reset(){
 el('end-screen').hidden=true;
 chosen=null;winner=null;preview=null;endAt=0;
 turn=0;aiThinkAt=0;
 feedback=[];animations=new Map();
 const crimsonDragons=Math.random()<.5;
 units=[...dealArmy(0,crimsonDragons?'Dragon':'Knight'),...dealArmy(1,crimsonDragons?'Knight':'Dragon')];
 reserves=[0,1].map(side=>({kind:units.find(u=>u.side===side).kind,count:0}));
 newArrivals=[];focus=units[0].at;
 log('Opening','You command the '+armyColor(0).toLowerCase()+' '+units[0].kind.toLowerCase()+'s. You move first. Each army gets one move per turn.');render();
}
function log(title,msg){el('status').textContent=title+(/[.!?]$/.test(title)?' ':'. ')+msg}
function resolveHit(target,at,hit,now){
 feedback.push({target:hit?null:target,at,hit,start:now});
 log(hit?'Hit':'Miss',address(at));
 if(!hit)return;
 units=units.filter(v=>v!==target);
 animations.delete(target);
 if(chosen===target)chosen=null;
 if(!units.some(v=>v.side===target.side)){
  winner=1-target.side;endAt=now+850;preview=null;chosen=null;
  const defeat=reserves[target.side].kind==='Knight'?'Knights destroyed!':'Dragons slayed!';
  const result=winner===0?'You win':'You lose';
  el('defeat-message').textContent=defeat;el('player-result').textContent=result;
  log(defeat,result);
 }
}
function endTurn(){
 if(winner!==null)return;
 chosen=null;turn=1-turn;
 if(turn===1)aiThinkAt=performance.now()+350;
}
function act(u,i){
 const now=performance.now();
 if(winner!==null||turn!==u.side||animations.size||!units.includes(u)||!moves(u).includes(i))return false;
 if(!u.side)chosen=null;
 const occupant=unitAt(i),target=occupant&&occupant.side!==u.side?occupant:null;
 const hit=!target||Math.random()<.5;
 if(target)resolveHit(target,i,hit,now);
 if(hit){
  if(earnsReinforcements(u,i)){u.hasRecruited=true;reserves[u.side].count+=2}
  const start=piecePosition(u),end=tileCenter(i);
  animations.set(u,{start,end,startTime:now,duration:landscapeMotion.matches?1:Math.min(650,175+distance(start,end)*.42)});
  u.at=i;
  if(winner===null)deployReserves();
 }
 endTurn();
 render();return true;
}
function computer(){
 const values={Dragon:3,Knight:5};
 let best,high=-Infinity;
 for(const unit of units.filter(v=>v.side===1))for(const at of moves(unit)){
  const occupant=unitAt(at),target=occupant?.side!==unit.side?occupant:null;
  const after=afterMove(units,unit,at);
  const moved=unitAt(at,after);
  const replies=after.filter(u=>u.side===0).flatMap(u=>moves(u,after));
  const risk=replies.includes(moved.at)?values[unit.kind]*.5:0;
  const attacks=moves(moved,after);
  const pressure=Math.max(0,...after.filter(u=>u.side===0&&attacks.includes(u.at)).map(u=>values[u.kind]))*.3;
  const centerDistance=Math.abs(at%columns-(columns-1)/2)+Math.abs(Math.floor(at/columns)-(ranks-1)/2);
  const score=(earnsReinforcements(unit,at)?values[unit.kind]*1.5:0)+(target?values[target.kind]:0)+pressure-risk-centerDistance*.15+Math.random();
  if(score>high){best=[unit,at];high=score}
 }
 return best;
}
function select(i){if(winner!==null||turn!==0||animations.size)return;
 const clicked=unitAt(i);
 if(clicked?.side===0)chosen=clicked===chosen?null:clicked;
 else if(chosen&&moves(chosen).includes(i)){act(chosen,i);return}else chosen=null;
 render();
}
function box(c,x,y,w,h,r,fill,stroke){c.beginPath();c.roundRect(x,y,w,h,r);c.fillStyle=fill;c.fill();if(stroke){c.strokeStyle=stroke;c.stroke()}}
function shape(path,fill){ctx.fillStyle=fill;ctx.fill(new Path2D(path))}
function dot(c,x,y,r,color){c.beginPath();c.arc(x,y,r,0,Math.PI*2);c.fillStyle=color;c.fill()}
const view={zoom:1,x:0,y:0};
const clamp=(n,min,max)=>Math.min(max,Math.max(min,n));
function positionView(x,y){
 view.x=clamp(x,boardWidth*(1-view.zoom),0);view.y=clamp(y,boardHeight*(1-view.zoom),0);
}
function zoomAt(value,anchor,destination=anchor){
 const z=clamp(value,1,4),ratio=z/view.zoom;
 view.zoom=z;
 positionView(destination.x-(anchor.x-view.x)*ratio,destination.y-(anchor.y-view.y)*ratio);
 render();
}
const center={x:boardWidth/2,y:boardHeight/2};
// Wing, neck, horned head and curling tail share the individual dragon's ink.
const dragonShape=new Path2D('M-3 9 C-18 20 -33 15 -34 2 C-39 25 -17 30 2 20 L0 28 L10 28 L11 19 Q22 15 21 2 L23 -4 L33 -5 L36 -12 L24 -16 L19 -25 L18 -17 L12 -21 L13 -14 Q8 -8 12 -1 Q12 5 7 6 Q8 -13 -6 -32 L-8 -19 L-27 -27 Q-16 -9 -23 1 Q-16 -5 -11 3 Q-6 0 -3 9Z');
// Right-facing profile, drawn in the reference silhouette's coordinate space.
const helmetShape=new Path2D([
 'M386 51 C455 39 525 73 500 142 L482 182 Q448 175 417 186 Q395 155 362 168 C305 182 342 276 306 317 Q290 333 260 341 Q291 307 282 245 Q268 271 255 285 Q225 187 309 127 Q272 138 247 163 C258 82 349 47 425 99 Q414 72 386 51Z',
 'M320 429 C357 387 339 351 338 311 C332 238 391 180 465 191 Q535 196 569 262 Q525 282 473 294 A40 40 0 1 0 457 363 Q445 440 320 429Z',
 'M479 305 Q584 279 625 226 Q636 272 642 328 L530 324 Q529 343 548 348 L641 370 Q590 449 596 504 Q493 463 454 399 Q468 381 470 356 Q496 337 479 305Z',
 'M358 442 Q417 441 446 408 Q467 442 510 470 Q510 506 535 527 Q508 519 468 499 Q404 462 349 459Z',
 'M246 564 C250 480 319 449 395 480 C448 498 492 531 549 543 Q579 577 598 629 C517 634 464 592 419 557 C350 507 293 502 246 564Z',
 'M444 297 A28 28 0 1 1 444 353 A28 28 0 1 1 444 297Z',
 ...[[537,384],[564,390],[590,398]].map(([x,y])=>
  'M'+(x-5)+' '+y+' q1 -7 7 -5 q5 1 3 8 l-11 42 q-2 6 -7 4 q-5 -1 -3 -7Z')
].join(' '));
function outlinePiece(painter,path,scale=1){
 if(painter!==ctx)return;
 painter.lineJoin='round';
 painter.strokeStyle='#392f30';painter.lineWidth=9/scale;painter.stroke(path);
 painter.strokeStyle='#fff3d8';painter.lineWidth=6/scale;painter.stroke(path);
}
function drawPiece(u,x,y,painter=ctx){
 painter.save();painter.translate(x,y);painter.fillStyle=u.ink;
 if(u.kind==='Dragon'){
  outlinePiece(painter,dragonShape);
  painter.fill(dragonShape);
  dot(painter,21,-12,1.8,'#fff7e9');
  painter.beginPath();painter.moveTo(-6,-21);painter.quadraticCurveTo(-3,-9,3,3);
  painter.strokeStyle='#fff7e9';painter.lineWidth=1.4;painter.stroke();
 }else{
  painter.scale(.12,.12);painter.translate(-444,-340);
  outlinePiece(painter,helmetShape,.12);
  painter.fill(helmetShape,'evenodd');
 }
 painter.restore();
}
function tileCenter(i){
 return {x:50+i%columns*100,y:50+Math.floor(i/columns)*100};
}
function piecePosition(unit){
 const motion=animations.get(unit);
 if(!motion)return tileCenter(unit.at);
 const t=clamp((performance.now()-motion.startTime)/motion.duration,0,1);
 const ease=t*t*(3-2*t);
 return {x:motion.start.x+(motion.end.x-motion.start.x)*ease,y:motion.start.y+(motion.end.y-motion.start.y)*ease};
}
function render(){
 const faction=side=>reserves[side].kind==='Knight'?'Knights':'Dragons';
 const labelText=winner===null?faction(turn)+' turn · '+(turn===0?'You':'Computer'):faction(winner)+' win';
 const knights=units.filter(unit=>unit.kind==='Knight').length;
 const countLabel=el('piece-count'),counts='Knights '+knights+' · Dragons '+(units.length-knights);
 if(countLabel.textContent!==counts)countLabel.textContent=counts;
 const turnLabel=el('turn-label');
 if(turnLabel.textContent!==labelText)turnLabel.textContent=labelText;
 const density=Math.min(devicePixelRatio||1,3);
 const width=Math.round(board.clientWidth*density),height=Math.round(board.clientHeight*density);
 if(!width||!height)return;
 if(board.width!==width||board.height!==height){board.width=width;board.height=height}
 ctx.resetTransform();ctx.clearRect(0,0,width,height);ctx.setTransform(width/boardWidth,0,0,height/boardHeight,0,0);
 ctx.translate(view.x,view.y);ctx.scale(view.zoom,view.zoom);
 drawLandscape();
 for(let i=0;i<cells;i++){
 const x=2+i%columns*100,y=2+(i/columns|0)*100,u=unitAt(i),active=u&&u===chosen;
 ctx.save();ctx.translate(x,y);ctx.lineWidth=active?4:1.5;
 const row=Math.floor(i/columns),homeSide=row<ranks/2?1:0;
 const grass=reserves[homeSide].kind==='Knight';
 if(!landscape||landscape.lost())ctx.drawImage(grass?grassTiles:stoneTiles,(i%columns)*100,row*100,100,100,0,0,100,100);
 ctx.strokeStyle=active?u.ink:grass?'#829667':'#656362';
 ctx.beginPath();ctx.roundRect(2,2,92,92,9);ctx.stroke();
 ctx.translate(48,48);
 if(keyboard&&focus===i){ctx.strokeStyle='#352e2d';ctx.lineWidth=2;ctx.setLineDash([5,4]);ctx.strokeRect(-40,-40,80,80)}
 ctx.restore();
 }
 if(chosen){
  for(const square of moves(chosen)){
   const p=tileCenter(square),offset=unitAt(square)?30:0;
   dot(ctx,p.x+offset,p.y+offset,8,'#fff8ee');
   dot(ctx,p.x+offset,p.y+offset,6,chosen.ink);
  }
 }
 for(const {unit} of newArrivals){
  const p=tileCenter(unit.at);
  ctx.save();ctx.lineWidth=6;ctx.globalAlpha=.27;
  box(ctx,p.x-44,p.y-44,88,88,9,unit.ink);
  ctx.globalAlpha=1;ctx.shadowColor=unit.ink;ctx.shadowBlur=9;
  ctx.strokeStyle=unit.ink;ctx.beginPath();ctx.roundRect(p.x-43,p.y-43,86,86,9);ctx.stroke();ctx.restore();
 }

 if(preview){
  const {start,end,ink}=preview;
  ctx.save();ctx.strokeStyle=ink;ctx.lineWidth=6;ctx.lineCap='round';
  for(const p of [start,end]){
   ctx.globalAlpha=.2;box(ctx,p.x-44,p.y-44,88,88,9,ink);
   ctx.globalAlpha=1;ctx.beginPath();ctx.roundRect(p.x-43,p.y-43,86,86,9);ctx.stroke();
  }
  ctx.setLineDash([10,11]);ctx.beginPath();ctx.moveTo(start.x,start.y);ctx.lineTo(end.x,end.y);ctx.stroke();ctx.restore();
 }
 for(const [unit,motion] of animations){
  const p=piecePosition(unit),start=motion.start;
  ctx.save();ctx.lineCap='round';ctx.lineWidth=4;ctx.strokeStyle=unit.ink;
  ctx.beginPath();ctx.moveTo(start.x,start.y);ctx.lineTo(p.x,p.y);ctx.stroke();
  dot(ctx,start.x,start.y,5,unit.ink);ctx.restore();
 }
 for(const unit of units){
  const p=piecePosition(unit);
  ctx.save();ctx.shadowColor='#fff7e4';ctx.shadowBlur=2.5*width/boardWidth*view.zoom;
  drawPiece(unit,p.x,p.y);ctx.restore();
 }

 for(const effect of feedback){
  const t=clamp((performance.now()-effect.start)/900,0,1);
  const p=effect.target&&units.includes(effect.target)?piecePosition(effect.target):tileCenter(effect.at);
  ctx.save();ctx.globalAlpha=Math.min(1,(1-t)*2.5);
  ctx.font='bold 27px system-ui';ctx.textAlign='center';ctx.lineJoin='round';ctx.lineWidth=5;
  const label=effect.hit?'Hit':'Miss',y=Math.max(25,p.y-25-t*25);
  ctx.strokeStyle='#33282a';ctx.fillStyle=effect.hit?'#ffe7a9':'#ffffff';
  ctx.strokeText(label,p.x,y);ctx.fillText(label,p.x,y);ctx.restore();
 }
}
function tick(){
 if(document.hidden)return;
 const now=performance.now();
 if(winner===null&&turn===1&&!animations.size&&now>=aiThinkAt){
  if(preview){
   const {unit,at}=preview;
   preview=null;act(unit,at);
  }else{
   const best=computer();
   if(best){
    const [unit,at]=best;
    preview={unit,at,start:tileCenter(unit.at),end:tileCenter(at),ink:unit.ink};
    aiThinkAt=performance.now()+300;
   }else endTurn();
  }
 }
 for(const [u,m] of animations)if(now>=m.startTime+m.duration)animations.delete(u);
 feedback=feedback.filter(f=>now-f.start<900);
 newArrivals=newArrivals.filter(a=>a.until>now&&units.includes(a.unit));
 if(winner!==null&&now>=endAt)el('end-screen').hidden=false;
 render();
}
const pointers=new Map();
let down=null,dragged=false;
function point(e){
 const r=board.getBoundingClientRect();
 return {x:(e.clientX-r.left)*boardWidth/r.width,y:(e.clientY-r.top)*boardHeight/r.height};
}
function midpoint(a,b){return {x:(a.x+b.x)/2,y:(a.y+b.y)/2}}
function distance(a,b){return Math.hypot(a.x-b.x,a.y-b.y)}
function pick(p){
 const x=(p.x-view.x)/view.zoom-2,y=(p.y-view.y)/view.zoom-2;
 if(x<0||y<0||x%100>94||y%100>94)return;
 const i=pos(Math.floor(x/100),Math.floor(y/100));
 if(i>=0){keyboard=false;focus=i;select(i)}
}
board.onpointerdown=e=>{
 if(e.button!==0||pointers.size>=2)return;
 board.setPointerCapture(e.pointerId);board.focus({preventScroll:true});
 const p=point(e);
 if(!pointers.size){down=p;dragged=false}else dragged=true;
 pointers.set(e.pointerId,p);
};
board.onpointermove=e=>{
 const old=pointers.get(e.pointerId);if(!old)return;
 const p=point(e),other=[...pointers].find(([id])=>id!==e.pointerId)?.[1];
 if(other){
  const d=distance(old,other);
  if(d>1)zoomAt(view.zoom*distance(p,other)/d,midpoint(old,other),midpoint(p,other));
 }else{
  const firstDrag=!dragged;
  if(!dragged && distance(p,down)*board.clientWidth/boardWidth<5)return;
  dragged=true;
  const start=firstDrag?down:old;
  positionView(view.x+p.x-start.x,view.y+p.y-start.y);render();
 }
 pointers.set(e.pointerId,p);
};
function release(e){
 if(!pointers.has(e.pointerId))return;
 pointers.delete(e.pointerId);
 if(e.type==='pointerup'&&!dragged)pick(point(e));
 if(!pointers.size)down=null;
}
board.onpointerup=board.onpointercancel=board.onlostpointercapture=release;
board.addEventListener('wheel',e=>{
 e.preventDefault();
 const delta=e.deltaY*(e.deltaMode===1?16:e.deltaMode===2?board.clientHeight:1);
 zoomAt(view.zoom*Math.exp(-clamp(delta,-500,500)*.003),point(e));
},{passive:false});
board.onkeydown=e=>{if(e.key==='0'){zoomAt(1,center);return}const dirs={ArrowLeft:[-1,0],ArrowRight:[1,0],ArrowUp:[0,-1],ArrowDown:[0,1]};if(dirs[e.key]){e.preventDefault();const [x,y]=dirs[e.key];const i=pos(focus%columns+x,(focus/columns|0)+y);if(i>=0)focus=i;keyboard=true;
 const left=(2+focus%columns*100)*view.zoom+view.x,top=(2+Math.floor(focus/columns)*100)*view.zoom+view.y;
 const tile=98*view.zoom;
 positionView(view.x+clamp(left,0,boardWidth-tile)-left,view.y+clamp(top,0,boardHeight-tile)-top);render()}else if(['Enter',' '].includes(e.key)){e.preventDefault();select(focus)}};
function drawLandscape(){
 if(landscape&&!landscape.lost())landscape.draw(board,view,reserves[1].kind==='Knight',landscapeMotion.matches?0:performance.now()/1000);
}
setInterval(tick,33);
new ResizeObserver(render).observe(board);reset();
