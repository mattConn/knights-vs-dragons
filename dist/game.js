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
let units,turn,round,chosen,rolling,winner,epoch=0,focus=58,keyboard=false,trail=null,frame=0;
const unitAt=(i,pieces=units)=>pieces.find(u=>u.at===i);
function canSwap(a,b){
 return b&&a.side===b.side&&((a.kind==='Shield'&&b.kind==='Knight')||(a.kind==='Knight'&&b.kind==='Shield'));
}
function adjacent(a,b){
 return Math.max(Math.abs(a%columns-b%columns),Math.abs(Math.floor(a/columns)-Math.floor(b/columns)))===1;
}
function moves(u,pieces=units){
 const found=[];
 for(const [dx,dy] of allDirections){
  const limit=u.kind==='Dragon'?Math.max(columns,ranks)-1:2;
  for(let step=1;step<=limit;step++){
   const at=pos(u.at%columns+dx*step,Math.floor(u.at/columns)+dy*step);
   if(at<0)break;
   const other=unitAt(at,pieces);
   if(!other||canSwap(u,other)||(other.side!==u.side&&u.kind!=='Shield'))found.push(at);
   if(other)break;
  }
 }
 return found;
}
function afterMove(pieces,u,at){
 const other=unitAt(at,pieces);
 const next=pieces.filter(v=>v!==u&&v!==other);
 next.push({...u,at:isFireball(u,at)?u.at:at});
 if(canSwap(u,other))next.push({...other,at:u.at});
 return next;
}
function isFireball(unit,at){
 if(unit.kind!=='Dragon')return false;
 const dx=Math.abs(at%columns-unit.at%columns);
 const dy=Math.abs(Math.floor(at/columns)-Math.floor(unit.at/columns));
 return dx===0||dy===0||dx>3;
}
function homeSquares(side){
 return Array.from({length:columns*3},(_,i)=>i+(side===0?columns*(ranks-3):0));
}
function dealArmy(side,kind){
 const back=side===0?ranks-1:0,forward=side===0?-1:1;
 const at=(file,depth)=>pos(side===0?file:columns-1-file,back+forward*depth);
 if(kind==='Dragon'){
  return piecePalettes[paletteIndex(kind)].map((ink,i)=>({
   kind,side,ink,hasRecruited:false,at:at(Math.floor((columns-7)/2)+i%7,Math.floor(i/7))
  }));
 }
 const army=[];
 for(const [i,ink] of piecePalettes[paletteIndex(kind)].entries()){
  const file=i+1;
  const shieldInk='#'+ink.slice(1).match(/../g).map(channel=>
   Math.round(parseInt(channel,16)*.84+255*.16).toString(16).padStart(2,'0')
  ).join('');
  army.push({kind,side,at:at(file,0),ink,hasRecruited:false},
   {kind:'Shield',side,at:at(file,1),ink:shieldInk,hasRecruited:false});
 }
 return army;
}
let reserves=[],newArrivals=[];
function earnsReinforcements(unit,to){
 const rank=unit.side===0?0:ranks-1;
 return unit.kind!=='Shield' && !unit.hasRecruited && Math.floor(unit.at/columns)!==rank && Math.floor(to/columns)===rank;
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
 newArrivals=[];
 for(const side of [0,1]){
  if(!reserves[side].count)continue;
  const home=homeSquares(side),kind=reserves[side].kind;
  const front=side===0?-columns:columns;
  while(reserves[side].count){
   const squares=home.filter(i=>!unitAt(i)&&(kind!=='Knight'||(home.includes(i+front)&&!unitAt(i+front))));
   if(!squares.length)break;
   const at=squares[Math.floor(Math.random()*squares.length)];
   const unit={at,side,kind,ink:reinforcementInk(side),hasRecruited:false};
   units.push(unit);newArrivals.push(unit);
   if(kind==='Knight'){
    const shield={at:at+front,side,kind:'Shield',ink:reinforcementInk(side),hasRecruited:false};
    units.push(shield);newArrivals.push(shield);
   }
   reserves[side].count--;
  }
 }
}
function reset(){
 el('end-screen').hidden=true;
 epoch++;turn=0;round=1;secondMove=false;chosen=null;rolling=false;winner=null;cancelAnimationFrame(frame);cancelAnimationFrame(rollFrame);combatRoll=null;preview=null;projectile=null;trail=null;
 const crimsonDragons=Math.random()<.5;
 units=[...dealArmy(0,crimsonDragons?'Dragon':'Knight'),...dealArmy(1,crimsonDragons?'Knight':'Dragon')];
 reserves=[0,1].map(side=>({kind:units.find(u=>u.side===side).kind,count:0}));
 newArrivals=[];focus=units[0].at;
 log('Opening','You command the '+armyColor(0).toLowerCase()+' '+units[0].kind.toLowerCase()+'s. Dragons move up to three squares diagonally. They fire along ranks and files at any distance, or diagonally beyond three squares, without moving. Knights move up to two squares in any of the eight directions. The knight army takes two actions per turn using any knights or shields. Dragons take one action. Shields move up to two squares in any direction and cannot capture. Adjacent attacks hit when the coin matches the attacker. Attacks from two or more squares away hit on a die roll of four or higher. Knights and shields move independently. Move onto any friendly piece of the other type to swap. Skip spends one action. The first time a knight reaches the far rank it recruits two knight–shield pairs. A dragon recruits two dragons. Capturing the last knight or the last dragon wins the game. You move first.');render();
}
function log(title,msg){el('status').textContent=title+(/[.!?]$/.test(title)?' ':'. ')+msg}
function finish(s,msg){
 winner=s;
 if(s===0||s===1){
  const defeat=reserves[1-s].kind==='Knight'?'Knights destroyed!':'Dragons slayed!';
  const result=s===0?'You win':'You lose';
  el('defeat-message').textContent=defeat;
  el('player-result').textContent=result;
  el('end-screen').hidden=false;
  log(defeat,result);
 }else log('Game over',msg);
 render();
}
const delay=ms=>new Promise(r=>setTimeout(r,ms));
let phase='',combatRoll=null,rollFrame=0,preview=null;
const tossTime=237.5,resultHold=1000;
let secondMove=false;
function canAct(unit){
 return unit.side===turn;
}
function skipAction(){
 if(rolling||winner!==null)return;
 chosen=null;log('Skip',armyColor(turn)+' skipped one action.');
 return completeAction();
}
el('skip').onclick=()=>{if(turn===0)skipAction()};
async function completeAction(){
 const token=epoch;
 secondMove=!secondMove&&reserves[turn].kind==='Knight';
 if(!secondMove){chosen=null;turn=1-turn;if(turn===0)round++}
 render();
 if(turn===1){await delay(180);if(token===epoch)computer()}
}
async function act(u,i){
 if(rolling||winner!==null||!canAct(u)||!moves(u).includes(i))return;
 const token=epoch,occupant=unitAt(i),target=occupant?.side!==u.side?occupant:null,from=address(u.at);
 const swap=canSwap(u,occupant);
 const follower=swap?{unit:occupant,at:u.at}:null;
 const ranged=isFireball(u,i);
 rolling=true;chosen=null;let advance=true;
 if(u.side===1){
  preview={start:tileCenter(u.at),end:tileCenter(i),ink:u.ink};
  const visible=p=>p.x*view.zoom+view.x>=48*view.zoom && p.x*view.zoom+view.x<=boardWidth-48*view.zoom &&
   p.y*view.zoom+view.y>=48*view.zoom && p.y*view.zoom+view.y<=boardHeight-48*view.zoom;
  if(!visible(preview.start)||!visible(preview.end))zoomAt(1,center);
  log('Computer move',u.kind+' from '+from+' to '+address(i)+'.');render();
  await delay(800);if(token!==epoch)return;
 }
 if(ranged){
  log('Fireball',armyColor(u.side)+' fires from '+from+' to '+address(i)+'.');
  await flyFireball(u,i,token);if(token!==epoch)return;
 }
 if(target){
  phase='Armies clash';startCombatRoll(u,target);
  log('Challenge',armyColor(u.side)+' '+u.kind+' attacks the '+target.kind+' on '+address(i)+'. '+combatRoll.label+'.',u.side);render();
  await delay(combatRoll.duration);if(token!==epoch)return;
  cancelAnimationFrame(rollFrame);
  combatRoll.settled=true;
  advance=combatRoll.hit;
  const report='Result: '+combatRoll.result+'.';
  phase=advance?'Attack succeeds':'Defender holds';log(combatRoll.isDie?'Die roll':'Coin toss',report+' '+phase+'.',advance?u.side:target.side);render();
  await delay(resultHold);if(token!==epoch)return;
  combatRoll=null;
  if(advance){
   units=units.filter(v=>v!==target);
   if(trail&&(trail.unit===target||trail.follower?.unit===target))trail=null;
  }
 }
 preview=null;
 if(advance&&!ranged){
  const moving=[{unit:u,at:i}];
  if(follower)moving.push(follower);
  const travelTime=beginMove(u,i);
  if(follower)trail.follower={unit:follower.unit,start:tileCenter(follower.unit.at),end:tileCenter(follower.at)};
  for(const {unit,at} of moving){
   if(earnsReinforcements(unit,at)){unit.hasRecruited=true;reserves[unit.side].count+=2}
   unit.at=at;
  }
  render();await delay(travelTime);if(token!==epoch)return;
 }
 if(advance&&target&&!units.some(v=>v.side===target.side&&v.kind!=='Shield')){
  rolling=false;
  return finish(u.side,armyColor(u.side)+' captured the last '+target.kind.toLowerCase()+'.');
 }
 if(advance&&(!ranged||target))deployReserves();
 phase=target?(advance?'Piece captured':'Attack repelled'):'Piece moved';
 const detail=armyColor(u.side)+' '+u.kind+(advance?' moved from '+from+' to '+address(i)+(target?' and captured the '+target.kind:''):' stays on '+from+'; the '+target.kind+' holds '+address(i))+'.';
 if(ranged){
  log('Fireball',target?(advance?'Hit. '+target.kind+' captured.':'Miss. The defender holds.'):'The fireball reached '+address(i)+'.');
 }else if(swap){
  log('Swap',u.kind+' and '+occupant.kind+' exchanged '+from+' and '+address(i)+'.');
 }else log(phase,detail,u.side);
 render();
 if(newArrivals.length){
  if(view.zoom>1)zoomAt(1,center);
  log('Reinforcements',newArrivals.map(v=>armyColor(v.side)+' '+v.kind+' on '+address(v.at)).join(', '));
  await delay(1000);if(token!==epoch)return;
  newArrivals=[];render();
 }
 rolling=false;
 return completeAction();
}
function computer(){
 const values={Dragon:3,Knight:5,Shield:2};
 let best,high=-1.5;
 for(const unit of units.filter(canAct))for(const at of moves(unit)){
  const occupant=unitAt(at),target=occupant?.side!==unit.side?occupant:null,ranged=isFireball(unit,at);
  if(ranged&&!target)continue;
  const after=afterMove(units,unit,at);
  const moved=unitAt(ranged?unit.at:at,after);
  const replies=after.filter(u=>u.side===0).flatMap(u=>moves(u,after));
  const risk=replies.includes(moved.at)?values[unit.kind]*.5:0;
  const attacks=moves(moved,after);
  const pressure=Math.max(0,...after.filter(u=>u.side===0&&attacks.includes(u.at)).map(u=>values[u.kind]))*.3;
  const centerDistance=Math.abs(at%columns-(columns-1)/2)+Math.abs(Math.floor(at/columns)-(ranks-1)/2);
  const score=(!ranged&&earnsReinforcements(unit,at)?values[unit.kind]*1.5:0)+(target?values[target.kind]:0)+pressure-risk-centerDistance*.15+Math.random();
  if(score>high){best=[unit,at];high=score}
 }
 if(best)act(...best);else skipAction();
}
function select(i){if(turn||rolling||winner!==null)return;
 const clicked=unitAt(i);
 if(chosen&&canSwap(chosen,clicked)&&moves(chosen).includes(i)){act(chosen,i);return}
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
const shieldShape=new Path2D('M0 -32 Q12 -24 27 -24 L25 2 Q22 21 0 33 Q-22 21 -25 2 L-27 -24 Q-12 -24 0 -32Z');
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
 }else if(u.kind==='Shield'){
  outlinePiece(painter,shieldShape);
  painter.fill(shieldShape);painter.scale(.76,.76);painter.strokeStyle='#fff5e8';painter.lineWidth=3;painter.stroke(shieldShape);
  painter.beginPath();painter.moveTo(0,-21);painter.lineTo(0,21);painter.stroke();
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
function beginMove(unit,to){
 cancelAnimationFrame(frame);
 const start=tileCenter(unit.at),end=tileCenter(to);
 const control=midpoint(start,end);
 const reduced=matchMedia('(prefers-reduced-motion: reduce)').matches;
 trail={unit,start,end,control,progress:reduced?1:0};
 if(reduced)return 0;
 const since=performance.now(),duration=Math.min(650,175+distance(start,end)*.42);
 function tick(now){
  const t=clamp((now-since)/duration,0,1);
  trail.progress=t*t*(3-2*t);
  render();
  if(t<1)frame=requestAnimationFrame(tick);
 }
 frame=requestAnimationFrame(tick);
 return duration;
}
function routePoint(move,t){
 const {start,control,end}=move,s=1-t;
 return {x:s*s*start.x+2*s*t*control.x+t*t*end.x,
         y:s*s*start.y+2*s*t*control.y+t*t*end.y};
}
function piecePosition(unit){
 if(unit===trail?.unit)return routePoint(trail,trail.progress);
 if(unit===trail?.follower?.unit){
  const {start,end}=trail.follower,t=trail.progress;
  return {x:start.x+(end.x-start.x)*t,y:start.y+(end.y-start.y)*t};
 }
 return tileCenter(unit.at);
}
function drawTrail(move){
 const {start,control,progress,unit}=move;
 const end=routePoint(move,progress);
 const bend={x:start.x+(control.x-start.x)*progress,y:start.y+(control.y-start.y)*progress};
 const ink=unit.ink;
 ctx.save();ctx.lineCap='round';ctx.lineJoin='round';
 ctx.beginPath();ctx.moveTo(start.x,start.y);ctx.quadraticCurveTo(bend.x,bend.y,end.x,end.y);
 for(const [width,color] of [[8,'#fff8ee'],[4,ink]]){
  ctx.lineWidth=width;ctx.strokeStyle=color;ctx.stroke();
 }
 dot(ctx,start.x,start.y,8,'#fff8ee');dot(ctx,start.x,start.y,5.6,ink);
 ctx.restore();
}
let projectile=null,flameSprite;
function flyFireball(unit,at,token){
 if(flameSprite===undefined)flameSprite=createFlameSprite();
 const start=tileCenter(unit.at),end=tileCenter(at),since=performance.now();
 const duration=clamp(distance(start,end)*.75,380,720);
 projectile={start,end,ink:unit.ink,rgb:unit.ink.slice(1).match(/../g).map(hex=>parseInt(hex,16)/255),progress:0};
 return new Promise(resolve=>{
  function tick(now){
   if(token!==epoch){resolve();return}
   projectile.progress=clamp((now-since)/duration,0,1);render();
   if(projectile.progress<1)requestAnimationFrame(tick);
   else{projectile=null;resolve()}
  }
  requestAnimationFrame(tick);
 });
}
function drawFireball(){
 const {start,end,ink,rgb,progress}=projectile,dx=end.x-start.x,dy=end.y-start.y;
 ctx.save();ctx.translate(start.x+dx*progress,start.y+dy*progress);ctx.rotate(Math.atan2(dy,dx));
 if(!flameSprite||!flameSprite(ctx,rgb,progress)){
  const glow=ctx.createRadialGradient(0,0,1,0,0,18);
  glow.addColorStop(0,'#fff4ce');glow.addColorStop(.5,ink);glow.addColorStop(1,ink+'00');
  shape('M-58 0 Q-20 -2 -7 -12 Q11 -10 10 0 Q9 14 -7 12 Q-25 4 -58 0Z',ink);
  dot(ctx,0,0,18,glow);
 }
 ctx.restore();
}
function render(){
 const faction=side=>reserves[side].kind==='Knight'?'Knights':'Dragons';
 const labelText=winner===null?faction(turn)+' turn'+(secondMove?' · second move':''):winner===2?'Draw':faction(winner)+' win';
 const skip=el('skip');
 skip.disabled=turn!==0||rolling||winner!==null;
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
   if(isFireball(chosen,square)){
    ctx.save();ctx.translate(p.x+offset,p.y+offset);ctx.scale(.65,.65);
    shape('M0 16 Q-17 13 -11 -2 L-6 2 Q-8 -9 4 -19 Q2 -7 9 -4 Q19 10 0 16Z',chosen.ink);
    ctx.restore();continue;
   }
   dot(ctx,p.x+offset,p.y+offset,8,'#fff8ee');
   dot(ctx,p.x+offset,p.y+offset,6,chosen.ink);
  }
 }
 for(const unit of newArrivals){
  const p=tileCenter(unit.at);
  ctx.save();ctx.lineWidth=6;ctx.globalAlpha=.27;
  box(ctx,p.x-44,p.y-44,88,88,9,unit.ink);
  ctx.globalAlpha=1;ctx.shadowColor=unit.ink;ctx.shadowBlur=9;
  ctx.strokeStyle=unit.ink;ctx.beginPath();ctx.roundRect(p.x-43,p.y-43,86,86,9);ctx.stroke();ctx.restore();
 }
 if(trail&&!preview)drawTrail(trail);
 if(preview){
  const {start,end,ink}=preview;
  ctx.save();ctx.strokeStyle=ink;ctx.lineWidth=6;ctx.lineCap='round';
  for(const p of [start,end]){
   ctx.globalAlpha=.2;box(ctx,p.x-44,p.y-44,88,88,9,ink);
   ctx.globalAlpha=1;ctx.beginPath();ctx.roundRect(p.x-43,p.y-43,86,86,9);ctx.stroke();
  }
  ctx.setLineDash([10,11]);ctx.beginPath();ctx.moveTo(start.x,start.y);ctx.lineTo(end.x,end.y);ctx.stroke();ctx.restore();
 }
 for(const unit of units){
  const p=piecePosition(unit);
  ctx.save();ctx.shadowColor='#fff7e4';ctx.shadowBlur=2.5*width/boardWidth*view.zoom;
  drawPiece(unit,p.x,p.y);ctx.restore();
 }

 if(projectile)drawFireball();
 if(combatRoll)drawCombatRoll(performance.now());
}
const coinMetals=[
 {bright:'#f9afb5',mid:'#c54a5e',dark:'#8c243f',engraving:'#53162c',rim:[.65,.20,.30]},
 {bright:'#c0deef',mid:'#688fae',dark:'#385f85',engraving:'#1b354e',rim:[.32,.49,.63]}
];
let coinFaces,coinRenderer;
function prepareCoins(){
 if(coinFaces)return;
 coinFaces=coinMetals.map(metal=>['Knight','Dragon'].map(kind=>{
  const c=document.createElement('canvas');c.width=c.height=256;
  const g=c.getContext('2d');g.translate(128,128);
  const sheen=g.createLinearGradient(-100,-110,90,120);
  sheen.addColorStop(0,metal.bright);sheen.addColorStop(.45,metal.mid);sheen.addColorStop(1,metal.dark);
  dot(g,0,0,127,sheen);
  g.strokeStyle=metal.engraving;g.lineWidth=4;g.beginPath();g.arc(0,0,115,0,Math.PI*2);g.stroke();
  g.scale(2.7,2.7);drawPiece({kind,ink:metal.engraving},0,0,g);return c;
 }));
 coinRenderer=createCoinRenderer(coinFaces);
}
let dieRenderer;
function startCombatRoll(attacker,target){
 const isDie=!adjacent(attacker.at,target.at);
 if(isDie){if(dieRenderer===undefined)dieRenderer=createDieRenderer()}
 else prepareCoins();
 const result=isDie?1+Math.floor(Math.random()*6):(Math.random()<.5?'Knight':'Dragon');
 combatRoll={palette:paletteIndex(attacker.kind),isDie,result,hit:isDie?result>=4:result===attacker.kind,
  label:isDie?'need 4 or higher':'need '+attacker.kind.toLowerCase(),
  start:performance.now(),duration:tossTime,settled:false,reduced:matchMedia('(prefers-reduced-motion: reduce)').matches};
 function tick(){
  if(!combatRoll||combatRoll.settled)return;
  render();rollFrame=requestAnimationFrame(tick);
 }
 tick();
}
function drawCombatRoll(now){
 const toss=combatRoll;
 const t=toss.settled||toss.reduced?1:clamp((now-toss.start)/toss.duration,0,1);
 const angle=(toss.result==='Knight'?0:Math.PI)+(1-t)**1.35*2*Math.PI;
 const lift=4*t*(1-t);
 ctx.save();ctx.setTransform(board.width/board.clientWidth,0,0,board.height/board.clientHeight,0,0);
 ctx.fillStyle='rgba(255,249,240,.48)';ctx.fillRect(0,0,board.clientWidth,board.clientHeight);
 ctx.translate(board.clientWidth/2,board.clientHeight/2);
 const radius=clamp(board.clientWidth*.11,34,80);
 ctx.font='600 '+clamp(radius*.32,16,24)+'px system-ui';ctx.textAlign='center';ctx.textBaseline='bottom';
 ctx.lineWidth=5;ctx.lineJoin='round';ctx.strokeStyle='#fff9f0';ctx.fillStyle='#352d2b';
 const label=toss.settled?toss.result+' · '+(toss.hit?'Hit':'Miss'):toss.label;
 const labelY=-radius*1.55-14;
 ctx.strokeText(label,0,labelY);ctx.fillText(label,0,labelY);
 if(toss.isDie){
  const metal=coinMetals[toss.palette];
  if(!dieRenderer?.(ctx,toss.result,t,radius*.8,metal.rim)){
   ctx.rotate((1-t)*Math.PI);
   box(ctx,-radius*.8,-radius*.8,radius*1.6,radius*1.6,8,metal.mid,metal.dark);
   ctx.font='bold '+radius+'px system-ui';ctx.textBaseline='middle';ctx.fillStyle='#fff6e9';ctx.fillText(toss.result,0,0);
  }
  ctx.restore();return;
 }
 const apparentRadius=radius*(1+.28*lift);
 ctx.save();ctx.filter='blur('+Math.round(2+lift*5)+'px)';
 ctx.fillStyle='rgba(48,33,40,'+(.22-lift*.08)+')';
 ctx.beginPath();ctx.ellipse(radius*(.04+.18*lift),radius*(.06+.16*lift),radius*.98,radius*.98,0,0,Math.PI*2);ctx.fill();ctx.restore();
 if(!coinRenderer?.(ctx,angle,apparentRadius,toss.palette,lift*.18,coinMetals[toss.palette].rim)){
  ctx.scale(Math.max(.065,Math.abs(Math.cos(angle))),1);
  ctx.drawImage(coinFaces[toss.palette][Math.cos(angle)>=0?0:1],-apparentRadius,-apparentRadius,2*apparentRadius,2*apparentRadius);
 }
 ctx.restore();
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
if(landscape)setInterval(()=>{if(!document.hidden&&!landscapeMotion.matches)drawLandscape()},50);
new ResizeObserver(render).observe(board);reset();
