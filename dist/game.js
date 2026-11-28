'use strict';
const el=id=>document.getElementById(id), board=el('board'), ctx=board.getContext('2d');
const files='ABCDEFGHIJKLMN', columns=files.length, ranks=8, cells=columns*ranks;
const boardWidth=columns*100, boardHeight=ranks*100;
// Stable lineup slots distinguish all copies of the same piece.
const piecePalettes=[
 ['#ec1752','#b72c35','#f35c36','#c02863','#ef5083','#d34628','#b33c64','#a92047','#f06a45','#ce1965','#dd3829','#e66479','#ae4935','#d35542'],
 ['#167daf','#385eac','#508ed5','#14889e','#668fb9','#346e9d','#596eb4','#28548b','#009eb2','#296ccd','#7286cb','#32868b','#4878b4','#385da1']
];
const grassTiles=makeTerrainAtlas(true,columns,ranks);
const stoneTiles=makeTerrainAtlas(false,columns,ranks);
const cloudTiles=makeCloudAtlas(columns,ranks);
const landscape=createLandscape(el('landscape'),grassTiles,stoneTiles);
const landscapeMotion=matchMedia('(prefers-reduced-motion: reduce)');
const paletteIndex=kind=>kind==='Dragon'?0:1;
const armyColor=side=>reserves[side].kind==='Dragon'?'Red':'Blue';
const orth=[[1,0],[-1,0],[0,1],[0,-1]], diag=[[1,1],[-1,1],[1,-1],[-1,-1]];
const address=i=>files[i%columns]+(ranks-Math.floor(i/columns));
const pos=(x,y)=>x>=0&&x<columns&&y>=0&&y<ranks?y*columns+x:-1;
let units,chosen,winner,focus=58,keyboard=false;
let turn,feedback,animations,preview,aiThinkAt,endAt;
let completedTurns=0,collapsedRings=0;
const maxCollapsedRings=Math.min(2,Math.floor((Math.min(columns,ranks)-2)/2));
const completedRounds=()=>Math.floor(completedTurns/2);
const ringOf=i=>Math.min(i%columns,columns-1-i%columns,Math.floor(i/columns),ranks-1-Math.floor(i/columns));
const playable=i=>i>=0&&i<cells&&ringOf(i)>=collapsedRings;
const ringWarning=()=>winner===null&&collapsedRings<maxCollapsedRings&&completedRounds()%10===9;
const unitAt=(i,pieces=units)=>pieces.find(u=>u.at===i);
function shieldBlock(u,target){
 if(u.kind!=='Dragon'||target?.kind!=='Knight'||!target.shield)return null;
 const dx=Math.sign(u.at%columns-target.at%columns),dy=Math.sign(Math.floor(u.at/columns)-Math.floor(target.at/columns));
 return target.shield[0]===dx&&target.shield[1]===dy?pos(target.at%columns+dx,Math.floor(target.at/columns)+dy):null;
}
function moves(u,pieces=units){
 const found=[];
 if(!playable(u.at))return found;
 const directions=u.kind==='Dragon'?diag:orth;
 const limit=u.kind==='Dragon'?Infinity:2;
 for(const [dx,dy] of directions){
  for(let step=1;step<=limit;step++){
   const at=pos(u.at%columns+dx*step,Math.floor(u.at/columns)+dy*step);
   if(!playable(at))break;
   const other=unitAt(at,pieces);
   if(!other||other.side!==u.side)found.push(at);
   if(other)break;
  }
 }
 return found;
}
function afterMove(pieces,u,at){
 const other=unitAt(at,pieces);
 const blocked=shieldBlock(u,other);
 if(blocked!==null)return pieces.map(v=>v===u?{...u,at:blocked}:v===other?{...v,shield:null}:v);
 const next=pieces.filter(v=>v!==u&&v!==other);
 next.push({...u,at});
 return next;
}
function startingShield(side,at){
 return [at%columns<columns/2?1:-1,side===0?-1:1];
}
function dealArmy(side,kind){
 const back=side===0?ranks-1:0,forward=side===0?-1:1;
 const at=(file,depth)=>pos(side===0?file:columns-1-file,back+forward*depth);
 const colors=piecePalettes[paletteIndex(kind)].slice(0,12);
 const rowWidth=kind==='Knight'?colors.length:6;
 const startingDepth=1;
 const firstFile=Math.floor((columns-rowWidth)/2);
 return colors.map((ink,i)=>{
  const square=at(firstFile+i%rowWidth,startingDepth+Math.floor(i/rowWidth));
  return {kind,side,ink,hasRecruited:false,shield:kind==='Knight'?startingShield(side,square):null,at:square};
 });
}
let reserves=[],newArrivals=[];
function reset(){
 el('end-screen').hidden=true;
 chosen=null;winner=null;preview=null;endAt=0;
 turn=0;aiThinkAt=0;
 completedTurns=0;collapsedRings=0;
 feedback=[];animations=new Map();
 const crimsonDragons=Math.random()<.5;
 units=[...dealArmy(0,crimsonDragons?'Dragon':'Knight'),...dealArmy(1,crimsonDragons?'Knight':'Dragon')];
 reserves=[0,1].map(side=>({kind:units.find(u=>u.side===side).kind,count:0}));
 newArrivals=[];focus=units[0].at;
 log('Opening','You command the '+armyColor(0).toLowerCase()+' '+units[0].kind.toLowerCase()+'s. You move first. Each army gets one move per turn.');render();
}
function log(title,msg){el('status').textContent=title+(/[.!?]$/.test(title)?' ':'. ')+msg}
function finishGame(side,title){
 winner=side;endAt=performance.now()+850;preview=null;chosen=null;
 const result=side==='draw'?'Draw':side===0?'You win':'You lose';
 el('defeat-message').textContent=title;el('player-result').textContent=result;
 log(title,result);
}
function shrinkBoard(){
 if(collapsedRings>=maxCollapsedRings)return;
 collapsedRings++;
 const removed=units.filter(u=>!playable(u.at));
 units=units.filter(u=>playable(u.at));
 for(const unit of removed)animations.delete(unit);
 preview=null;chosen=null;
 if(!playable(focus)&&units.length)focus=units[0].at;
 const alive=[0,1].map(side=>units.some(u=>u.side===side));
 if(!alive[0]&&!alive[1])finishGame('draw','Both armies lost to the shrinking board');
 else if(!alive[0]||!alive[1])finishGame(alive[0]?0:1,'The shrinking board claimed an army');
 else log('Board shrank',removed.length+' pieces eliminated. Grey squares are out of play.');
}
function resolveHit(target,at,hit,now){
 feedback.push({target:hit?null:target,at,hit,start:now});
 log(hit?'Hit':'Miss',address(at));
 if(!hit)return;
 units=units.filter(v=>v!==target);
 animations.delete(target);
 if(chosen===target)chosen=null;
 if(!units.some(v=>v.side===target.side)){
  const defeat=reserves[target.side].kind==='Knight'?'Knights destroyed!':'Dragons slayed!';
  finishGame(1-target.side,defeat);
 }
}
function endTurn(){
 if(winner!==null)return;
 completedTurns++;
 chosen=null;turn=1-turn;
 if(completedTurns%20===0)shrinkBoard();
 else if(completedTurns%20===18&&ringWarning())log('Board warning','The outer playable ring will collapse after each army takes one more turn.');
 if(turn===1)aiThinkAt=performance.now()+350;
}
function act(u,i){
 const now=performance.now();
 if(winner!==null||turn!==u.side||animations.size||!units.includes(u)||!moves(u).includes(i))return false;
 const occupant=unitAt(i),target=occupant&&occupant.side!==u.side?occupant:null;
 const hit=!target||Math.random()<.5;
 const blocked=hit&&target?shieldBlock(u,target):null;
 if(blocked!==null){
  target.shield=null;i=blocked;
  feedback.push({target,at:target.at,hit:true,label:'Hit',start:now});
  log('Hit',address(target.at));
 }else if(target)resolveHit(target,i,hit,now);
 if(hit){
  const start=piecePosition(u),end=tileCenter(i);
  animations.set(u,{start,end,startTime:now,duration:landscapeMotion.matches?1:Math.min(650,175+distance(start,end)*.42)});
  u.at=i;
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
  const moved=after.find(v=>v.side===unit.side&&v.ink===unit.ink);
  const replies=after.filter(u=>u.side===0).flatMap(u=>moves(u,after));
  const risk=replies.includes(moved.at)?values[unit.kind]*.5:0;
  const attacks=moves(moved,after);
  const pressure=Math.max(0,...after.filter(u=>u.side===0&&attacks.includes(u.at)).map(u=>values[u.kind]))*.3;
  const centerDistance=Math.abs(at%columns-(columns-1)/2)+Math.abs(Math.floor(at/columns)-(ranks-1)/2);
  const escape=ringWarning()?(ringOf(moved.at)>collapsedRings?0:-100)+(ringOf(unit.at)===collapsedRings?20:0):0;
  const score=escape+(target?(shieldBlock(unit,target)!==null?1:values[target.kind]):0)+pressure-risk-centerDistance*.15+Math.random();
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
// Dragon-head reference redrawn as a vector silhouette, without the tongue.
const dragonShape=new Path2D([
 'M96 41 C135 89 194 113 251 135 L306 158 C253 119 221 100 213 47 C242 94 296 114 336 146 L330 128 C358 146 389 163 415 189 L411 173 Q430 186 440 201 Q454 207 464 209 L489 197 L520 214 Q530 209 535 218 Q557 254 541 289 Q533 278 525 272 Q521 291 506 303 Q512 280 504 269 L493 266 Q497 291 477 312 Q483 284 474 264 L467 264 Q462 284 453 293 Q455 277 450 268 Q440 289 431 299 Q433 281 428 270 L413 293 L413 274 Q390 282 381 306 Q391 325 411 349 L406 369 L414 363 L410 386 L427 375 Q426 391 419 401 Q432 400 443 391 Q443 406 436 415 Q455 410 469 394 Q466 414 458 427 L462 425 Q448 464 415 479 Q422 464 423 454 Q393 463 367 455 Q389 450 397 432 Q371 423 343 406 Q360 407 374 401 Q338 360 291 356 C261 352 247 371 260 405 C274 436 307 453 330 482 Q362 520 367 567 L318 540 Q325 551 325 560 Q238 552 170 533 Q151 500 140 470 Q134 488 133 520 C110 479 100 443 109 388 Q85 401 67 431 C73 378 93 335 115 307 Q83 308 54 325 Q91 273 149 242 Q116 229 85 232 Q138 204 192 206 Q172 184 144 170 Q208 168 249 194 C234 169 205 155 177 137 C135 109 112 81 96 41 Z',
 // Retain the eye, nostril and back ridge highlights.
 'M334 198 Q363 190 407 216 Q385 211 374 218 Q368 218 362 209 Q351 200 334 198 Z',
 'M486 219 Q502 222 515 233 Q500 224 486 219 Z',
 'M184 235 Q210 230 242 238 L223 243 L254 267 Q226 278 203 297 Q237 296 258 306 Q234 328 223 349 Q253 340 288 344 Q244 347 207 362 Q219 333 242 313 Q217 303 177 307 Q208 280 242 265 L217 246 Z'
].join(' '));
const dragonAccents=new Path2D('M334 198 Q363 190 407 216 Q385 211 374 218 Q368 218 362 209 Q351 200 334 198 Z M184 235 Q210 230 242 238 L223 243 L254 267 Q226 278 203 297 Q237 296 258 306 Q234 328 223 349 Q253 340 288 344 Q244 347 207 362 Q219 333 242 313 Q217 303 177 307 Q208 280 242 265 L217 246 Z');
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
  painter.shadowBlur=0;
  painter.shadowColor='transparent';
  painter.scale(.135,.135);painter.translate(-301,-304);
  outlinePiece(painter,dragonShape,.135);
  painter.fill(dragonShape,'evenodd');
  painter.fillStyle='#fff3d8';painter.strokeStyle='#fff3d8';
  painter.lineWidth=9;painter.lineJoin='round';
  painter.fill(dragonAccents);painter.stroke(dragonAccents);
 }else{
  painter.scale(.12,.12);painter.translate(-444,-340);
  outlinePiece(painter,helmetShape,.12);
  painter.fill(helmetShape,'evenodd');
 }
 painter.restore();
 if(u.shield){
  const [dx,dy]=u.shield;
  drawShield(painter,x+dx*35,y+dy*35,u.ink);
 }
}
function drawShield(painter,x,y,ink){
 painter.save();painter.translate(x,y);painter.globalAlpha=1;
 // Peaked top, curved sides and pointed base with the reference's inset border.
 painter.beginPath();painter.moveTo(0,-15);painter.lineTo(13,-11);
 painter.bezierCurveTo(12.5,4,9,12,0,15);
 painter.bezierCurveTo(-9,12,-12.5,4,-13,-11);painter.closePath();
 painter.fillStyle='#fff3d8';painter.fill();
 painter.strokeStyle='#392f30';painter.lineWidth=1.3;painter.lineJoin='round';painter.stroke();
 painter.beginPath();painter.moveTo(0,-12.3);painter.lineTo(10.6,-9.2);
 painter.bezierCurveTo(10.1,3.8,7.2,10.2,0,12.2);
 painter.bezierCurveTo(-7.2,10.2,-10.1,3.8,-10.6,-9.2);painter.closePath();
 painter.fillStyle=ink;painter.fill();painter.restore();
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
 const labelText=winner===null?'Round '+(completedRounds()+1)+' - '+faction(turn)+' turn - '+(turn===0?'You':'Computer'):winner==='draw'?'Draw':faction(winner)+' win';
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

 // Draw danger over terrain and pieces so the warning visibly dims the whole ring.
 const cloudDrift=landscapeMotion.matches?0:(performance.now()*.006)%boardWidth;
 for(let i=0;i<cells;i++){
  const closed=!playable(i),warning=ringWarning()&&ringOf(i)===collapsedRings;
  if(!closed&&!warning)continue;
  ctx.save();ctx.globalAlpha=closed?.78:.34;
  const x=i%columns*100,y=Math.floor(i/columns)*100;
  const sourceX=(x-cloudDrift+boardWidth)%boardWidth;
  const firstWidth=Math.min(100,boardWidth-sourceX);
  ctx.drawImage(cloudTiles,sourceX,y,firstWidth,100,x,y,firstWidth,100);
  if(firstWidth<100)ctx.drawImage(cloudTiles,0,y,100-firstWidth,100,x+firstWidth,y,100-firstWidth,100);
  ctx.restore();
 }

 for(const effect of feedback){
  const t=clamp((performance.now()-effect.start)/900,0,1);
  const p=effect.target&&units.includes(effect.target)?piecePosition(effect.target):tileCenter(effect.at);
  ctx.save();ctx.globalAlpha=Math.min(1,(1-t)*2.5);
  ctx.font='bold 27px system-ui';ctx.textAlign='center';ctx.lineJoin='round';ctx.lineWidth=5;
  const label=effect.label||(effect.hit?'Hit':'Miss'),y=Math.max(25,p.y-25-t*25);
  ctx.strokeStyle='#33282a';ctx.fillStyle=effect.hit?'#ffe7a9':'#ffffff';
  ctx.strokeText(label,p.x,y);ctx.fillText(label,p.x,y);ctx.restore();
 }
}
function tick(){
 if(document.hidden)return;
 const now=performance.now();
 if(winner===null&&turn===0&&!animations.size&&!units.some(u=>u.side===0&&moves(u).length)){
  log('No legal moves','Your turn is skipped.');endTurn();
 }
 if(winner===null&&turn===1&&!animations.size&&now>=aiThinkAt){
  if(preview){
   const {unit,at}=preview;
   preview=null;
   act(unit,at);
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
 const old=pointers.get(e.pointerId);
 if(!old)return;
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
