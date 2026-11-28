const fs = require('node:fs');
const vm = require('node:vm');
const assert = require('node:assert/strict');
const path = require('node:path');
const painter = new Proxy({}, {get:(object,key)=>object[key] ?? (()=>{}),set:(object,key,value)=>(object[key]=value,true)});
const elements = new Map();
function element(id) {
 if (!elements.has(id)) elements.set(id, {
  textContent:'',hidden:false,clientWidth:1400,clientHeight:800,style:{},
  getContext:()=>painter,addEventListener(){},focus(){},
  getBoundingClientRect:()=>({left:0,top:0,width:1400,height:800}),
 });
 return elements.get(id);
}
const context = vm.createContext({
 assert, document:{getElementById:element,hidden:false},
 makeTerrainAtlas:()=>({}),makeCloudAtlas:()=>({}),createLandscape:()=>({lost:()=>false,draw(){}}),
 matchMedia:()=>({matches:true}),Path2D:function(){},ResizeObserver:class{observe(){}},
 setInterval(){},performance:{now:()=>1000},devicePixelRatio:1,
});
vm.runInContext(fs.readFileSync(path.join(__dirname,'../dist/game.js'),'utf8'),context);
vm.runInContext(`
function setup(knightSide=0){
 const knight={kind:'Knight',side:knightSide,at:pos(4,4),ink:'#00f',hasRecruited:false};
 const dragon={kind:'Dragon',side:1-knightSide,at:pos(0,0),ink:'#f00',hasRecruited:false};
 units=[knight,dragon];turn=knightSide;winner=null;chosen=knight;
 completedTurns=0;collapsedRings=0;animations=new Map();feedback=[];newArrivals=[];preview=null;aiThinkAt=0;
 reserves=[0,1].map(side=>({kind:side===knightSide?'Knight':'Dragon',count:0}));
 Math.random=()=>0;
 return {knight,dragon};
}
{
 const {knight}=setup();knight.shield=[1,-1];
 assert.equal(act(knight,pos(5,4)),true);
 assert.equal(turn,1,'Movement immediately ends turn');
 animations.clear();
 assert.equal(act(knight,pos(6,4)),false,'Only one movement per turn');
 assert.equal(knight.shield.join(','),'1,-1','Moving preserves fixed shield corner');
}
for(const [dx,dy] of diag){
 const {knight}=setup();
 for(const step of [1,2])assert.equal(act(knight,pos(4+dx*step,4+dy*step)),false,'Knights cannot move diagonally');
}
for(const [dx,dy] of orth){
 const {knight}=setup();
 for(const step of [1,2])assert.equal(moves(knight).includes(pos(4+dx*step,4+dy*step)),true,'Knights retain orthogonal range');
}
for(const [dx,dy] of diag){
 const {knight,dragon}=setup();
 knight.shield=[dx,dy];dragon.at=pos(4+dx*3,4+dy*3);turn=1;chosen=null;
 const predicted=afterMove(units,dragon,knight.at);
 assert.equal(predicted.length,2);
 assert.equal(predicted.find(u=>u.kind==='Dragon').at,pos(4+dx,4+dy));
 assert.equal(knight.shield.length,2,'AI simulation must not mutate real shield');
 assert.equal(act(dragon,knight.at),true);
 assert.equal(units.length,2,'Shield preserves knight');
 assert.equal(knight.shield,null);
 assert.equal(dragon.at,pos(4+dx,4+dy),'Dragon lands next to knight');
 assert.equal(winner,null);
}
{
 const {knight,dragon}=setup();knight.shield=[-1,-1];turn=1;
 const originalDrawShield=drawShield;let shieldDraws=0;
 drawShield=(...args)=>{shieldDraws++;originalDrawShield(...args)};
 drawPiece(knight,450,450);assert.equal(shieldDraws,1);
 act(dragon,knight.at);
 drawPiece(knight,450,450);assert.equal(shieldDraws,1,'Broken shield is no longer drawn');
 drawShield=originalDrawShield;
 animations.clear();turn=1;
 act(dragon,knight.at);
 assert.equal(units.includes(knight),false,'Subsequent hit defeats the unshielded knight');
}
{
 const {knight,dragon}=setup();knight.shield=[-1,-1];dragon.at=pos(3,3);turn=1;
 act(dragon,knight.at);
 assert.equal(dragon.at,pos(3,3),'Adjacent attacker stays on its square');
 assert.equal(new Set(units.map(u=>u.at)).size,units.length);
}
{
 const {knight,dragon}=setup();knight.shield=[-1,-1];turn=1;Math.random=()=>.9;
 act(dragon,knight.at);
 assert.equal(knight.shield.length,2,'Miss preserves shield');
 assert.equal(dragon.at,pos(0,0));assert.equal(units.length,2);
}
{
 const {knight,dragon}=setup();knight.shield=[1,1];turn=1;
 act(dragon,knight.at);
 assert.equal(units.includes(knight),false,'Other directions remain vulnerable');
 assert.equal(winner,1);
}
{
 const {knight}=setup();knight.shield=[1,-1];
 for(const [dx,dy] of diag){
  chosen=knight;pick({x:450+dx*35,y:450+dy*35});
  assert.equal(knight.shield.join(','),'1,-1','Clicking a corner cannot reposition shield');
 }
 knight.shield=null;
 for(const [dx,dy] of diag){
  chosen=knight;pick({x:450+dx*35,y:450+dy*35});
  assert.equal(knight.shield,null,'Clicking cannot restore broken shield');
 }
}
{
 const {knight}=setup(1);knight.shield=[1,1];preview={unit:knight,at:pos(5,4)};tick();
 assert.equal(turn,0);
 assert.equal(knight.shield.join(','),'1,1','Computer cannot reposition shield');
}
{
 const {knight,dragon}=setup();dragon.at=pos(5,4);Math.random=()=>.9;
 assert.equal(act(knight,dragon.at),true);
 assert.equal(turn,1,'Missed knight attack also ends turn');
 assert.equal(knight.at,pos(4,4));
}
{
 const {dragon}=setup();
 assert.equal(moves(dragon,[dragon]).includes(pos(7,7)),true,'Dragon range remains unbounded');
 for(const side of [0,1])assert.equal(dealArmy(side,'Knight').every(u=>Math.floor(u.at/columns)===(side===0?6:1)),true);
 for(const side of [0,1]){
  const dragons=dealArmy(side,'Dragon');
  assert.equal(dragons.length,12,'Dragons start with twelve pieces');
  assert.equal(new Set(dragons.map(u=>u.at)).size,12);
  for(const row of side===0?[5,6]:[1,2])assert.equal(dragons.filter(u=>Math.floor(u.at/columns)===row).length,6,'Six dragons per starting row, one row inward');
  const knights=dealArmy(side,'Knight');
  assert.equal(knights.length,12,'Knights start with twelve pieces');
  assert.equal(new Set(knights.map(u=>u.at)).size,12);
  assert.equal(knights.every(u=>u.at%columns>=1&&u.at%columns<=12),true,'Knights centered with one empty column on each side');
  const expected=u=>[u.at%columns<7?1:-1,side===0?-1:1].join(',');
  assert.equal(dealArmy(side,'Knight').every(u=>u.shield.join(',')===expected(u)),true,'Starting shields face forward and inward on both halves');
  assert.equal(dealArmy(side,'Dragon').every(u=>u.shield===null),true);
 }
}
`,context);
vm.runInContext(`
for(const side of [0,1]){
 for(const kind of ['Knight','Dragon']){
  const {knight,dragon}=setup(kind==='Knight'?side:1-side);
  const unit=kind==='Knight'?knight:dragon;
  unit.at=pos(2,side===0?1:6);turn=side;chosen=null;
  const destination=pos(kind==='Knight'?2:3,side===0?0:7);
  assert.equal(act(unit,destination),true);
  assert.equal(units.filter(u=>u.side===side).length,1,kind+' cannot spawn reinforcements');
  assert.equal(newArrivals.length,0);
 }
}
`,context);
vm.runInContext(`
{
 const {knight,dragon}=setup();dragon.at=pos(9,3);
 const edgeKnight={kind:'Knight',side:0,at:pos(0,3),ink:'#abc',shield:[1,-1]};
 const edgeDragon={kind:'Dragon',side:1,at:pos(13,4),ink:'#def'};
 units.push(edgeKnight,edgeDragon);
 for(let i=0;i<17;i++)endTurn();
 assert.equal(completedRounds(),8);assert.equal(ringWarning(),false);
 endTurn();assert.equal(completedRounds(),9);assert.equal(ringWarning(),true);
 assert.equal(collapsedRings,0);assert.equal(playable(edgeKnight.at),true,'Warning ring remains playable');
 endTurn();assert.equal(collapsedRings,0,'One army turn does not complete a round');
 endTurn();assert.equal(completedRounds(),10);assert.equal(collapsedRings,1);
 assert.equal(ringWarning(),false);
 assert.equal(units.length,2,'Both edge pieces die, including shielded knights');
 assert.equal(playable(pos(0,3)),false);assert.equal(playable(pos(13,3)),false);
 assert.equal(playable(pos(3,0)),false);assert.equal(playable(pos(3,7)),false);
 assert.equal(Array.from({length:cells},(_,i)=>i).filter(playable).length,72,'First shrink leaves 12 by 6');
 knight.at=pos(1,3);
 assert.equal(moves(knight).includes(pos(0,3)),false,'Knights cannot enter grey ring');
 dragon.at=pos(2,2);
 assert.equal(moves(dragon).includes(pos(0,0)),false,'Dragons cannot cross grey ring');
 knight.at=pos(5,3);dragon.at=pos(8,4);
 for(let i=0;i<18;i++)endTurn();
 assert.equal(collapsedRings,1);assert.equal(ringWarning(),true);
 endTurn();endTurn();assert.equal(collapsedRings,2);
 assert.equal(Array.from({length:cells},(_,i)=>i).filter(playable).length,40,'Second shrink leaves 10 by 4');
 for(let i=0;i<18;i++)endTurn();
 assert.equal(ringWarning(),false,'No warning once minimum board size is reached');
 for(let i=0;i<42;i++)endTurn();
 shrinkBoard();
 assert.equal(collapsedRings,2,'The board cannot shrink more than twice');
 assert.equal(units.length,2);assert.equal(winner,null);
 assert.equal(Array.from({length:cells},(_,i)=>i).filter(playable).length,40);
 render();
}
{
 const {knight}=setup();completedTurns=19;turn=1;
 endTurn();assert.equal(winner,0,'Surviving army wins after collapse');
 assert.equal(units.length,1);assert.equal(units[0],knight);
}
{
 const {knight,dragon}=setup();completedTurns=19;turn=1;
 knight.at=pos(4,3);dragon.at=pos(0,0);
 assert.equal(act(dragon,pos(2,2)),true,'Dragon can escape warning ring on final turn');
 assert.equal(units.includes(dragon),true);assert.equal(winner,null);
 assert.equal(collapsedRings,1);
}
reset();assert.equal(completedTurns,0);assert.equal(collapsedRings,0);
`,context);
console.log('Passed combat, movement, shrinking-board timing, warnings, elimination, legal boundaries, win/draw outcomes, and reset.');
