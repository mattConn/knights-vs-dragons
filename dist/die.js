// The six faces use opposite pairs 1/6, 2/5 and 3/4.
function createDieRenderer(){
 const surface=document.createElement('canvas');
 surface.width=surface.height=384;
 const gl=surface.getContext('webgl',{alpha:true,antialias:true,depth:true});
 if(!gl)return null;
 const program=gl.createProgram();
 const sources=[
  [gl.VERTEX_SHADER,`attribute vec2 corner;
   uniform vec3 axisU,axisV;
   uniform mat3 rotation;
   varying vec2 uv;
   void main(){
    vec3 p=rotation*(axisU*corner.x+axisV*corner.y+cross(axisU,axisV));
    gl_Position=vec4(.54*p.x,.54*p.y,-.5*p.z,1.);uv=corner;
   }`],
  [gl.FRAGMENT_SHADER,`precision mediump float;
   uniform float number,light;uniform vec3 ink;varying vec2 uv;
   float pip(vec2 center){return 1.-smoothstep(.135,.155,length(uv-center));}
   void main(){
    float p=0.;
    if(number==1.||number==3.||number==5.)p=pip(vec2(0.));
    if(number>=2.)p=max(p,max(pip(vec2(-.52)),pip(vec2(.52))));
    if(number>=4.)p=max(p,max(pip(vec2(-.52,.52)),pip(vec2(.52,-.52))));
    if(number==6.)p=max(p,max(pip(vec2(-.52,0.)),pip(vec2(.52,0.))));
    float rim=.7*smoothstep(.966,.996,max(abs(uv.x),abs(uv.y)));
    gl_FragColor=vec4(mix(ink*light,vec3(1.,.96,.89),max(p,rim)),1.);
   }`]
 ];
 for(const [type,src] of sources){
  const shader=gl.createShader(type);gl.shaderSource(shader,src);gl.compileShader(shader);
  gl.attachShader(program,shader);gl.deleteShader(shader);
 }
 gl.linkProgram(program);if(!gl.getProgramParameter(program,gl.LINK_STATUS))return null;
 gl.useProgram(program);gl.enable(gl.DEPTH_TEST);
 const buffer=gl.createBuffer();gl.bindBuffer(gl.ARRAY_BUFFER,buffer);
 gl.bufferData(gl.ARRAY_BUFFER,new Float32Array([-1,-1,1,-1,-1,1,1,1]),gl.STATIC_DRAW);
 const corner=gl.getAttribLocation(program,'corner');gl.enableVertexAttribArray(corner);gl.vertexAttribPointer(corner,2,gl.FLOAT,false,0,0);
 const loc=Object.fromEntries(['rotation','axisU','axisV','ink','light','number'].map(k=>[k,gl.getUniformLocation(program,k)]));
 const faces=[[[1,0,0],[0,1,0]],[[0,0,-1],[0,1,0]],[[1,0,0],[0,0,-1]],[[1,0,0],[0,0,1]],[[0,0,1],[0,1,0]],[[-1,0,0],[0,1,0]]];
 const angles=[[0,0],[-.5,0],[0,.5],[0,-.5],[.5,0],[1,0]];
 return (ctx,value,t,radius,ink)=>{
  if(gl.isContextLost())return false;
  const spin=(1-t)**1.4;
  const yaw=Math.PI*(angles[value-1][0]+spin),pitch=Math.PI*(angles[value-1][1]+spin*1.3);
  const a=Math.cos(yaw),b=Math.sin(yaw),c=Math.cos(pitch),d=Math.sin(pitch);
  gl.uniformMatrix3fv(loc.rotation,false,[a,b*d,-b*c,0,c,d,b,-a*d,a*c]);gl.uniform3fv(loc.ink,ink);
  gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);
  faces.forEach(([u,v],i)=>{
   gl.uniform3fv(loc.axisU,u);gl.uniform3fv(loc.axisV,v);gl.uniform1f(loc.number,i+1);
   const depth=[a*c,-b*c,d,-d,b*c,-a*c][i];
   gl.uniform1f(loc.light,.68+.32*Math.max(0,depth));
   gl.drawArrays(gl.TRIANGLE_STRIP,0,4);
  });
  const half=radius/.54;ctx.drawImage(surface,-half,-half,half*2,half*2);return true;
 };
}
