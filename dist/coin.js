// Textured end caps and a ridged metal edge, rotated around the vertical axis.
function createCoinRenderer(faces){
 const surface=document.createElement('canvas');
 surface.width=surface.height=384;
 const gl=surface.getContext('webgl',{alpha:true,antialias:true,depth:true});
 if(!gl)return null;
 const program=gl.createProgram();
 const shaders=[
  [gl.VERTEX_SHADER,`attribute vec3 position;
   attribute vec2 uv;
   attribute float side;
   uniform vec2 spin,tilt;
   varying vec2 tex;
   varying float face;
   void main(){
    float x=position.x*spin.x+position.z*spin.y;
    float z=position.z*spin.x-position.x*spin.y;
    float y=position.y*tilt.x-z*tilt.y;
    float depth=position.y*tilt.y+z*tilt.x;
    gl_Position=vec4(x*.95,-y*.95,-depth*.6,1.);
    tex=uv;face=side;
   }`],
  [gl.FRAGMENT_SHADER,`precision mediump float;
   uniform sampler2D knight,dragon;
   uniform vec3 rim;
   varying vec2 tex;
   varying float face;
   void main(){
    if(face>1.5)gl_FragColor=vec4(rim*(.83+.17*cos(tex.x*360.)),1.);
    else if(face>.5)gl_FragColor=texture2D(dragon,tex);
    else gl_FragColor=texture2D(knight,tex);
   }`]
 ];
 for(const [type,source] of shaders){
  const shader=gl.createShader(type);gl.shaderSource(shader,source);gl.compileShader(shader);
  gl.attachShader(program,shader);gl.deleteShader(shader);
 }
 gl.linkProgram(program);if(!gl.getProgramParameter(program,gl.LINK_STATUS))return null;
 gl.useProgram(program);gl.enable(gl.DEPTH_TEST);
 const mesh=[],segments=96,h=.065;
 for(let i=0;i<segments;i++){
  const a=i*2*Math.PI/segments,b=(i+1)*2*Math.PI/segments;
  const p=[Math.cos(a),Math.sin(a)],q=[Math.cos(b),Math.sin(b)];
  for(const side of [0,1]){
   for(const [x,y] of [[0,0],p,q])mesh.push(x,y,side?-h:h,(1+(side?-x:x))/2,(1+y)/2,side);
  }
  for(const [point,z,u] of [[p,h,i],[q,h,i+1],[p,-h,i],[q,h,i+1],[q,-h,i+1],[p,-h,i]])
   mesh.push(...point,z,u/segments,0,2);
 }
 const buffer=gl.createBuffer();gl.bindBuffer(gl.ARRAY_BUFFER,buffer);
 gl.bufferData(gl.ARRAY_BUFFER,new Float32Array(mesh),gl.STATIC_DRAW);
 for(const [name,size,offset] of [['position',3,0],['uv',2,3],['side',1,5]]){
  const loc=gl.getAttribLocation(program,name);gl.enableVertexAttribArray(loc);gl.vertexAttribPointer(loc,size,gl.FLOAT,false,24,offset*4);
 }
 const textures=faces.map(pair=>pair.map(image=>{
  const texture=gl.createTexture();gl.bindTexture(gl.TEXTURE_2D,texture);
  gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,image);
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR);
  return texture;
 }));
 gl.uniform1i(gl.getUniformLocation(program,'knight'),0);
 gl.uniform1i(gl.getUniformLocation(program,'dragon'),1);
 const spin=gl.getUniformLocation(program,'spin'),tilt=gl.getUniformLocation(program,'tilt'),rim=gl.getUniformLocation(program,'rim');
 return (ctx,angle,radius,side,pitch,rimColor)=>{
  if(gl.isContextLost())return false;
  textures[side].forEach((texture,i)=>{gl.activeTexture(gl.TEXTURE0+i);gl.bindTexture(gl.TEXTURE_2D,texture)});
  gl.uniform3fv(rim,rimColor);gl.uniform2f(tilt,Math.cos(pitch),Math.sin(pitch));
  gl.uniform2f(spin,Math.cos(angle),Math.sin(angle));gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);
  gl.drawArrays(gl.TRIANGLES,0,mesh.length/6);
  const half=radius/.95;ctx.drawImage(surface,-half,-half,half*2,half*2);return true;
 };
}
