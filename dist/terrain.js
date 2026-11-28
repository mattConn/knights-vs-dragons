// Paint the two terrain atlases once. The seed keeps the artwork still during moves.
function makeTerrainAtlas(grass,columns,ranks){
 const atlas=document.createElement('canvas');
 atlas.width=columns*100;atlas.height=ranks*100;
 const g=atlas.getContext('2d');
 let seed=grass?7351:4231;
 function random(){seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296}
 for(let row=0;row<ranks;row++)for(let col=0;col<columns;col++){
  g.save();g.translate(col*100,row*100);
  g.beginPath();g.roundRect(2,2,92,92,9);g.clip();
  const dark=(col+row)%2;
  const wash=g.createLinearGradient(0,0,80,95);
  wash.addColorStop(0,grass?(dark?'#9dd471':'#d1e998'):(dark?'#98999a':'#c1b8a9'));
  wash.addColorStop(1,grass?(dark?'#74ad55':'#a3cf70'):(dark?'#76777e':'#928f91'));
  g.fillStyle=wash;g.fillRect(0,0,100,100);
  for(let n=0;n<230;n++){
   g.fillStyle=n%2?'rgba(37,42,28,.10)':'rgba(255,248,218,.16)';
   g.fillRect(random()*96,random()*96,1+random()*2.4,1+random());
  }
  if(grass){
   for(let n=0;n<24;n++){
    const x=random()*94,y=random()*94,h=3+random()*5;
    g.strokeStyle=n%3?'rgba(64,98,45,.33)':'rgba(245,247,179,.65)';g.lineWidth=1.25;
    g.beginPath();g.moveTo(x-3,y-h*.65);g.lineTo(x,y);g.quadraticCurveTo(x+1,y-h*.7,x+3,y-h);g.stroke();
   }
  }else{
   // Branching edge fractures leave the square's center clear for the pieces.
   g.save();g.translate(48,48);g.rotate(Math.floor(random()*4)*Math.PI/2);
   const x=random()*34-17,y=-24+random()*10;
   g.beginPath();g.moveTo(x-9,-50);g.lineTo(x-6,-34);g.lineTo(x+2,-29);g.lineTo(x,y);g.lineTo(x+8,y+9);
   g.moveTo(x+2,-29);g.lineTo(x+13,-31);g.lineTo(x+18,-27);
   g.strokeStyle='rgba(39,35,35,.65)';g.lineWidth=2;g.stroke();
   if(random()<.4){g.beginPath();g.moveTo(x-6,-34);g.lineTo(x+2,-29);g.lineTo(x,y);g.strokeStyle='#ef985c';g.lineWidth=.9;g.stroke()}
   g.restore();
  }
  g.restore();
 }
 return atlas;
}

// Horizontally seamless cloud field for continuous rightward drift.
function makeCloudAtlas(columns,ranks){
 const atlas=document.createElement('canvas');
 atlas.width=columns*100;atlas.height=ranks*100;
 const g=atlas.getContext('2d');
 let seed=91837;
 const random=()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296};
 g.fillStyle='#281536';g.fillRect(0,0,atlas.width,atlas.height);
 for(const [count,size,opacity] of [[100,160,.42],[230,65,.28],[430,24,.14]]){
  for(let i=0;i<count;i++){
   const x=random()*atlas.width,y=random()*atlas.height,r=size*(.5+random());
   const light=random()>.42,color=light?'174,88,217':'8,3,20';
   const stretch=.55+random()*.4;
   for(const wrap of [-atlas.width,0,atlas.width]){
    if(x+wrap+r<0||x+wrap-r>atlas.width)continue;
    g.save();g.translate(x+wrap,y);g.scale(1,stretch);
    const mist=g.createRadialGradient(0,0,0,0,0,r);
    mist.addColorStop(0,'rgba('+color+','+opacity+')');
    mist.addColorStop(.45,'rgba('+color+','+opacity*.65+')');
    mist.addColorStop(1,'rgba('+color+',0)');
    g.fillStyle=mist;g.fillRect(-r,-r,r*2,r*2);g.restore();
   }
  }
 }
 for(let i=0;i<atlas.width*atlas.height/12;i++){
  g.fillStyle=random()>.5?'rgba(217,156,246,.065)':'rgba(6,2,15,.09)';
  g.fillRect(random()*atlas.width,random()*atlas.height,1,1);
 }
 return atlas;
}

// Sample the static detail and animate cloud banks and smoke in board coordinates.
function createLandscape(canvas,grass,stone){
 const gl=canvas.getContext('webgl',{alpha:true,depth:false,antialias:false});
 if(!gl)return null;
 const program=gl.createProgram();
 const vertex='attribute vec2 corner; varying vec2 screen; void main(){screen=vec2(corner.x,-corner.y)*.5+.5;gl_Position=vec4(corner,0.,1.);}';
 const fragment=`precision highp float;
 varying vec2 screen;
 uniform sampler2D meadow,basalt,noiseGrid;
 uniform vec2 pan,boardSize;
 uniform float zoom,clock,grassAbove;
 // Filter between shared lattice samples, including across the wrapping seam.
 float noise(vec2 p){
  vec2 f=fract(p);
  vec2 blend=f*f*f*(f*(f*6.-15.)+10.);
  return texture2D(noiseGrid,(floor(p)+.5+blend)/128.).r;
 }
 float fbm(vec2 p){
  mat2 turn=mat2(.8,.6,-.6,.8);
  float f=.55*noise(p);
  p=turn*p*2.03+7.;f+=.27*noise(p);
  p=turn*p*2.02+13.;f+=.13*noise(p);
  return f+.05*noise(turn*p*2.01+31.);
 }
 void main(){
  vec2 world=(screen*boardSize-pan)/zoom;
  vec2 uv=(world-2.)/boardSize,p=world*.01;
  bool green=(world.y<boardSize.y*.5)==(grassAbove>.5);
  vec4 base=green?texture2D(meadow,uv):texture2D(basalt,uv);
  if(base.a<.01){gl_FragColor=vec4(0.);return;}
  vec3 color=base.rgb;
  float patches=fbm(p*3.1);
  float fade=smoothstep(0.,.65,abs(p.y-boardSize.y*.005));
  if(green){
   color+=vec3(.13,.14,.055)*(patches-.48);
   vec2 drift=p*vec2(.48,.63)-vec2(clock*.084,clock*.023);
   float cloud=fbm(drift+vec2(2.,12.));
   float shade=fbm(drift+vec2(1.78,11.73));
   color*=1.-.13*fade*smoothstep(.50,.71,shade);
   float cloudAlpha=.48*fade*smoothstep(.45,.78,cloud);
   color=mix(color,vec3(.99,1.,.96),cloudAlpha);
  }else{
   float grain=noise(p*37.);
   float veins=1.-smoothstep(.018,.09,abs(patches-.48));
   color+=vec3((patches-.5)*.18+(grain-.5)*.05-veins*.045);
   vec2 drift=p*vec2(.57,.66)+vec2(-clock*.047,clock*.105);
   drift.x+=.45*sin(drift.y*1.25+fbm(drift)*1.8);
   float smoke=fbm(drift+43.);
   color=mix(color,vec3(.15,.16,.20),.34*fade*smoothstep(.40,.80,smoke));
   color=mix(color,vec3(.82,.82,.84),.21*fade*smoothstep(.48,.81,fbm(drift+vec2(.35,31.))));
  }
  gl_FragColor=vec4(color*base.a,base.a);
 }`;
 for(const [type,src] of [[gl.VERTEX_SHADER,vertex],[gl.FRAGMENT_SHADER,fragment]]){
  const shader=gl.createShader(type);gl.shaderSource(shader,src);gl.compileShader(shader);
  gl.attachShader(program,shader);gl.deleteShader(shader);
 }
 gl.linkProgram(program);if(!gl.getProgramParameter(program,gl.LINK_STATUS))return null;
 gl.useProgram(program);
 const buffer=gl.createBuffer();gl.bindBuffer(gl.ARRAY_BUFFER,buffer);
 gl.bufferData(gl.ARRAY_BUFFER,new Float32Array([-1,-1,3,-1,-1,3]),gl.STATIC_DRAW);
 const corner=gl.getAttribLocation(program,'corner');gl.enableVertexAttribArray(corner);gl.vertexAttribPointer(corner,2,gl.FLOAT,false,0,0);
 for(const [i,atlas] of [grass,stone].entries()){
  gl.activeTexture(gl.TEXTURE0+i);gl.bindTexture(gl.TEXTURE_2D,gl.createTexture());
  gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,atlas);
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);
  gl.uniform1i(gl.getUniformLocation(program,i?'basalt':'meadow'),i);
 }
 // A power-of-two texture can repeat with linear filtering on WebGL 1.
 const noiseGrid=new Uint8Array(128*128);
 let seed=1729;
 for(let i=0;i<noiseGrid.length;i++){
  seed=(Math.imul(seed,1664525)+1013904223)>>>0;
  noiseGrid[i]=seed>>>24;
 }
 gl.activeTexture(gl.TEXTURE2);gl.bindTexture(gl.TEXTURE_2D,gl.createTexture());
 gl.texImage2D(gl.TEXTURE_2D,0,gl.LUMINANCE,128,128,0,gl.LUMINANCE,gl.UNSIGNED_BYTE,noiseGrid);
 gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR);
 gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.LINEAR);
 gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.REPEAT);
 gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.REPEAT);
 gl.uniform1i(gl.getUniformLocation(program,'noiseGrid'),2);
 const loc=Object.fromEntries(['boardSize','pan','zoom','grassAbove','clock'].map(k=>[k,gl.getUniformLocation(program,k)]));
 gl.uniform2f(loc.boardSize,grass.width,grass.height);
 return {lost:()=>gl.isContextLost(),draw(board,view,grassAbove,time){
  const w=Math.max(1,board.clientWidth),h=Math.max(1,board.clientHeight);
  if(canvas.width!==w||canvas.height!==h){canvas.width=w;canvas.height=h;gl.viewport(0,0,w,h)}
  gl.uniform2f(loc.pan,view.x,view.y);gl.uniform1f(loc.zoom,view.zoom);
  gl.uniform1f(loc.grassAbove,Number(grassAbove));gl.uniform1f(loc.clock,time);gl.drawArrays(gl.TRIANGLES,0,3);
 }};
}
