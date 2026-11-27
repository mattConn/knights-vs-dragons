// Render the flame to a small GPU surface, then composite it with the board camera.
function createFlameSprite(){
 const surface=document.createElement('canvas');
 surface.width=192;surface.height=96;
 const gl=surface.getContext('webgl',{alpha:true,premultipliedAlpha:false,antialias:false});
 if(!gl)return null;
 const program=gl.createProgram();
 const sources=[
  [gl.VERTEX_SHADER,'attribute vec2 corner; void main(){ gl_Position=vec4(corner,0.,1.); }'],
  [gl.FRAGMENT_SHADER,`precision mediump float;
   uniform vec3 ink;
   uniform float time;
   void main(){
    vec2 p=(gl_FragCoord.xy-vec2(142.,48.))/32.;
    float tail=clamp(-p.x/3.8,0.,1.);
    float wave=(sin(p.x*6.-time*17.)*.16+sin(p.x*13.-time*23.)*.08)*tail;
    float width=.69*(1.-tail)+.04;
    float plume=exp(-4.*pow(abs((p.y-wave)/width),2.))*(1.-tail)*step(p.x,0.);
    float r=length(p);
    float body=exp(-2.8*r*r);
    float glow=exp(-1.9*r*r)*.6;
    float alpha=clamp(max(body,plume)*1.8+glow,0.,1.);
    vec3 color=mix(ink,vec3(1.,.96,.86),.85*exp(-14.*r*r));
    gl_FragColor=vec4(color,alpha*smoothstep(-4.3,-3.6,p.x));
   }`]
 ];
 for(const [type,src] of sources){
  const shader=gl.createShader(type);gl.shaderSource(shader,src);gl.compileShader(shader);
  gl.attachShader(program,shader);gl.deleteShader(shader);
 }
 gl.linkProgram(program);if(!gl.getProgramParameter(program,gl.LINK_STATUS))return null;
 gl.useProgram(program);
 const buffer=gl.createBuffer();gl.bindBuffer(gl.ARRAY_BUFFER,buffer);
 gl.bufferData(gl.ARRAY_BUFFER,new Float32Array([-1,-1,3,-1,-1,3]),gl.STATIC_DRAW);
 const corner=gl.getAttribLocation(program,'corner');gl.enableVertexAttribArray(corner);gl.vertexAttribPointer(corner,2,gl.FLOAT,false,0,0);
 const tint=gl.getUniformLocation(program,'ink'),time=gl.getUniformLocation(program,'time');
 return (ctx,rgb,t)=>{
  if(gl.isContextLost())return false;
  gl.uniform3fv(tint,rgb);gl.uniform1f(time,t);gl.drawArrays(gl.TRIANGLES,0,3);
  ctx.drawImage(surface,-71,-24,96,48);return true;
 };
}
