'use strict';
const el=id=>document.getElementById(id), board=el('board'), ctx=board.getContext('2d');
const mountain=[3,12,15,26,32,36], grove=[8,18,29,40], shrine=[0,6,42,48];
const colors=['#a52d3c','#495562'], names=['Crimson','Ash'];
const orth=[[1,0],[-1,0],[0,1],[0,-1]], diag=[[1,1],[-1,1],[1,-1],[-1,-1]];
const spots=[...orth,...diag], address=i=>'ABCDEFG'[i%7]+(7-Math.floor(i/7));
const pos=(x,y)=>x>=0&&x<7&&y>=0&&y<7?y*7+x:-1;
let units,land,turn,round,chosen,rolling,winner,epoch=0,focus=24,keyboard=false,last=-1,dice,notes,report;
const unitAt=i=>units.find(u=>u.at===i);
const count=s=>land.filter(v=>v===s).length;
function moves(u){
 const found=[];
 const dirs=u.kind==='Warden'?spots:u.kind==='Lancer'?orth:diag;
 for(const [dx,dy] of dirs)for(let step=1;step<=(u.kind==='Warden'?1:2);step++){
  const i=pos(u.at%7+dx*step,Math.floor(u.at/7)+dy*step);
  if(i<0||mountain.includes(i)||unitAt(i)?.side===u.side)break;
  found.push(i);if(unitAt(i))break;
 }return found;
}
function reset(){
 epoch++;turn=0;round=1;chosen=null;rolling=false;winner=null;last=-1;dice=[0,0];notes=[];report='Dice roll when armies clash.';
 units=[{at:24,kind:'Warden',side:0},{at:37,kind:'Lancer',side:0},{at:39,kind:'Seer',side:0},{at:10,kind:'Warden',side:1},{at:4,kind:'Lancer',side:1},{at:2,kind:'Seer',side:1}];
 land=Array(49).fill(-1);units.forEach(u=>land[u.at]=u.side);log('Both armies enter the vale.');update();
}
function log(msg){notes.unshift([round,msg]);notes=notes.slice(0,3)}
function claim(u,i){land[i]=u.side;if(shrine.includes(i))for(const [dx,dy] of orth){
 const j=pos(i%7+dx,Math.floor(i/7)+dy);if(j>=0&&!mountain.includes(j)&&!unitAt(j))land[j]=u.side;
}}
function finish(s,msg){winner=s;log(msg);update()}
const delay=ms=>new Promise(r=>setTimeout(r,ms)), roll=()=>1+Math.floor(Math.random()*6);
async function act(u,i){
 if(rolling||winner!==null||!moves(u).includes(i))return;
 const token=epoch,target=unitAt(i);rolling=true;chosen=null;let advance=true;
 if(target){report='Rolling for '+address(i)+'…';update();
 for(let n=0;n<10;n++){dice=[roll(),roll()];drawDice();await delay(65);if(token!==epoch)return}
 const bonus=grove.includes(i)?1:0;advance=dice[u.side]>dice[target.side]+bonus;
 report=names[u.side]+' '+dice[u.side]+' vs '+names[target.side]+' '+dice[target.side]+(bonus?' + 1 grove':'')+'. '+(advance?'Attacker wins.':'Defender holds.');
 if(advance)units=units.filter(v=>v!==target);
 }
 if(advance){u.at=i;claim(u,i);last=i}
 log(names[u.side]+' '+u.kind+(target?(advance?' captured the '+target.kind+' on ':' was repelled at '):' moved to ')+address(i)+'.');
 rolling=false;
 if(target?.kind==='Warden'&&advance)return finish(u.side,'The rival Warden fell.');
 if(count(u.side)>=16)return finish(u.side,names[u.side]+' claimed 16 lands.');
 if(turn===1&&round===30){const diff=count(0)-count(1);return finish(diff===0?2:diff>0?0:1,'The final season ended.')}
 turn=1-turn;if(turn===0)round++;
 if(!units.some(v=>v.side===turn&&moves(v).length))return finish(1-turn,'The opposing army has no legal move.');
 update();if(turn===1){await delay(target?1400:850);if(token===epoch)computer()}
}
function computer(){let best=null,high=-Infinity;
 for(const u of units.filter(v=>v.side===1))for(const i of moves(u)){
 const t=unitAt(i),w=units.find(v=>v.side===0&&v.kind==='Warden');
 const old=u.at;u.at=i;const threatened=units.some(v=>v.side===0&&v!==t&&moves(v).includes(i));u.at=old;
 const score=Math.random()*2+(land[i]===0?3:land[i]===-1?2:0)+(t?(t.kind==='Warden'?12:3):0)+(grove.includes(i)?0.7:0)+(shrine.includes(i)?orth.filter(([dx,dy])=>{const j=pos(i%7+dx,Math.floor(i/7)+dy);return j>=0&&!mountain.includes(j)&&!unitAt(j)&&land[j]!==1}).length*1.8:0)-(threatened?(u.kind==='Warden'?7:1.4):0)-.14*(Math.abs(w.at%7-i%7)+Math.abs((w.at/7|0)-(i/7|0)));
 if(score>high){best=[u,i];high=score}
 }if(best)act(...best);
}
function select(i){if(turn||rolling||winner!==null)return;
 if(unitAt(i)?.side===0)chosen=chosen===unitAt(i)?null:unitAt(i);
 else if(chosen&&moves(chosen).includes(i)){act(chosen,i);return}else chosen=null;
 update();
}
function update(){
 el('round').textContent='ROUND '+String(round).padStart(2,'0');el('you').textContent=count(0);el('cpu').textContent=count(1);
 el('bar1').style.width=count(0)/43*100+'%';el('bar2').style.width=count(1)/43*100+'%';
 el('side').textContent=winner!==null?'✦  GAME OVER':rolling?'⚄  BATTLE':turn?'●  ASH TURN':'●  YOUR TURN';
 el('instruction').textContent=winner!==null?['Crimson wins','Ash wins','A divided vale'][winner]:rolling?'The dice are rolling':turn?'Ash is thinking…':chosen?'Move your '+chosen.kind:'Command your army';
 el('hint').textContent=winner!==null?notes[0][1]:rolling?'The defender holds on a tie.':turn?'Your rival is choosing a move.':chosen?({Warden:'One tile in any direction.',Lancer:'Up to two tiles in a straight line.',Seer:'Up to two tiles diagonally.'}[chosen.kind])+' Choose a marked tile.':'Select a crimson piece to see its moves.';
 el('result').textContent=report;el('notes').replaceChildren(...notes.map(([r,m])=>{const li=document.createElement('li'),tag=document.createElement('span');tag.textContent=String(r).padStart(2,'0');li.append(tag,m);return li}));
 render();drawDice();
}
function box(c,x,y,w,h,r,fill,stroke){c.beginPath();c.roundRect(x,y,w,h,r);c.fillStyle=fill;c.fill();if(stroke){c.strokeStyle=stroke;c.stroke()}}
function shape(path,fill){ctx.fillStyle=fill;ctx.fill(new Path2D(path))}
function dot(c,x,y,r,color){c.beginPath();c.arc(x,y,r,0,Math.PI*2);c.fillStyle=color;c.fill()}
function render(){
 const scale=Math.max(1,Math.min(devicePixelRatio||1,3))*board.clientWidth/730;if(!scale)return;
 board.width=Math.round(730*scale);board.height=Math.round(730*scale);ctx.setTransform(board.width/730,0,0,board.height/730,0,0);
 const legal=chosen?moves(chosen):[];
 for(let i=0;i<49;i++){
 const x=26+i%7*100,y=4+(i/7|0)*100,rock=mountain.includes(i),owner=land[i],u=unitAt(i),active=chosen&&u===chosen;
 ctx.save();ctx.translate(x,y);ctx.lineWidth=active?4:2.5;
 box(ctx,2,2,92,92,17,rock?'#a52c3a':owner===0?'#f6d6d1':owner===1?'#dee3e4':'#fffaf6',active?'#9b2234':rock?'#9c2c38':owner===1?'#abb6bb':'#eeb6b4');
 ctx.translate(48,48);
 if(rock)shape('M-30 15 Q-32 15 -30 11 L-15 -13 Q-13 -17 -10 -13 L-4 -4 L8 -22 Q11 -26 14 -20 L30 11 Q33 16 28 16Z','#f9b2ac');
 if(!u&&shrine.includes(i))shape('M0 -29 Q4 -5 24 0 Q5 4 0 29 Q-4 5 -24 0 Q-5 -4 0 -29Z','#d97a80');
 if(!u&&grove.includes(i))shape('M-2 27 L-2 13 Q-23 7 -27 -12 Q-9 -13 -2 5 Q-15 -11 0 -30 Q14 -14 4 4 Q12 -12 27 -12 Q24 7 3 14 L2 27Z','#d88083');
 if(u){const color=colors[u.side];
 if(u.kind==='Warden'){shape('M-19 25 L-12 6 Q-20 0 -19 -10 A19 19 0 1 1 19 -10 Q20 1 12 7 L20 25 Q2 28 -19 25Z',color);dot(ctx,-7,-10,3.2,'#ffefe7');dot(ctx,7,-10,3.2,'#ffefe7')}
 if(u.kind==='Lancer'){shape('M-20 24 L-13 5 L-16 -5 L-18 -21 L-9 -21 L-9 -13 L-4 -13 L-4 -23 L4 -23 L4 -13 L10 -13 L10 -21 L18 -21 L16 -5 L12 5 L20 24Z',color);box(ctx,-9,-1,18,4,2,'#fff3e6')}
 if(u.kind==='Seer'){shape('M-20 25 L-10 6 Q-23 -9 0 -29 Q22 -10 11 6 L20 25Z',color);shape('M-10 -6 Q0 -17 10 -6 Q0 5 -10 -6Z','#fff3e6');dot(ctx,0,-6,3,color)}
 }
 if(legal.includes(i)){if(u){ctx.lineWidth=4;ctx.strokeStyle='#a52d3c';ctx.strokeRect(-38,-38,76,76)}else dot(ctx,0,0,8,'#a52d3cbf')}
 if(last===i)dot(ctx,32,32,3.5,'#887364');
 if(keyboard&&focus===i){ctx.strokeStyle='#352e2d';ctx.lineWidth=2;ctx.setLineDash([5,4]);ctx.strokeRect(-40,-40,80,80)}
 ctx.restore();
 }
 ctx.fillStyle='#968a80';ctx.font='14px monospace';ctx.textAlign='center';for(let n=0;n<7;n++){ctx.fillText('ABCDEFG'[n],74+n*100,725);ctx.fillText(7-n,10,56+n*100)}
}
function drawDice(){dice.forEach((n,i)=>{const c=el('die'+(i+1)).getContext('2d');c.clearRect(0,0,96,96);box(c,4,7,88,86,18,i?'#343f4a':'#7e2230');box(c,4,2,88,85,18,colors[i]);
 const pips=[[],[[0,0]],[[-1,-1],[1,1]],[[-1,-1],[0,0],[1,1]],[[-1,-1],[1,-1],[-1,1],[1,1]],[[-1,-1],[1,-1],[0,0],[-1,1],[1,1]],[[-1,-1],[1,-1],[-1,0],[1,0],[-1,1],[1,1]]];
 if(n===0)box(c,35,42,26,5,2,'#f4e7dc');else for(const [x,y] of pips[n])dot(c,48+x*21,45+y*20,6.8,'#fff2e6');
 el('die'+(i+1)).setAttribute('aria-label',names[i]+' die '+(n||'awaiting battle'));
 })}
board.onclick=e=>{const b=board.getBoundingClientRect(),x=(e.clientX-b.left)*730/b.width-26,y=(e.clientY-b.top)*730/b.height-4;
 if(x<0||y<0||x%100>94||y%100>94)return;const i=pos(x/100|0,y/100|0);if(i>=0){keyboard=false;focus=i;select(i)}};
board.onkeydown=e=>{const dirs={ArrowLeft:[-1,0],ArrowRight:[1,0],ArrowUp:[0,-1],ArrowDown:[0,1]};if(dirs[e.key]){e.preventDefault();const [x,y]=dirs[e.key];const i=pos(focus%7+x,(focus/7|0)+y);if(i>=0)focus=i;keyboard=true;render()}else if(['Enter',' '].includes(e.key)){e.preventDefault();select(focus)}};
function modal(title,html,confirm=false){el('modalTitle').textContent=title;el('body').innerHTML=html;el('confirm').hidden=!confirm;el('modal').showModal()}
el('guide').onclick=()=>modal('Field guide','<p>You command Crimson. Claim <b>16 lands</b> or capture the Ash Warden to win. After 30 rounds, the larger realm wins.</p><p><b>Warden</b> · The two-eyed piece steps one tile in any direction.<br><b>Lancer</b> · The tower travels up to two tiles horizontally or vertically.<br><b>Seer</b> · The pointed piece travels up to two tiles diagonally.</p><p>Mountains and armies block movement. Land keeps your color after you leave. Landing on a <b>shrine ✦</b> also claims each empty neighboring tile horizontally and vertically.</p><p>Move onto an enemy to roll one die each. A higher attack captures the piece. Otherwise both armies stay put. The defender gets <b>+1 in a grove</b> and wins ties.</p>');
el('restart').onclick=()=>modal('Start a new game?','<p>This will reset the battlefield and both armies.</p>',true);el('confirm').onclick=reset;
window.addEventListener('resize',render);reset();
