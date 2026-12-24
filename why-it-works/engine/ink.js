import * as T from 'three'
import {RoundedBoxGeometry} from 'three/addons/geometries/RoundedBoxGeometry.js'
import {ease} from './timing.js'
export function group(parent,xyz=[0,0,0]){
  const g=new T.Group()
  parent.add(g)
  g.position.set(...xyz)
  return g
}
export function solid(parent,geo,color,xyz,ink=0x291e25){
  const mat=Array.isArray(color)||color.isMaterial?color:new T.MeshLambertMaterial({color,flatShading:false})   // a material, a list of materials (one per geometry group) or a colour
  const obj=new T.Mesh(geo,mat)
  obj.position.set(...xyz)
  parent.add(obj)
  obj.castShadow=obj.receiveShadow=true
  if(ink!==false){
    const edges=new T.EdgesGeometry(geo,24)
    const lines=new T.LineSegments(edges,new T.LineBasicMaterial({color:ink}))
    lines.layers.set(1)
    obj.add(lines)
  }
  return obj
}
export const box=(parent,size,color,pos,ink)=>solid(parent,new T.BoxGeometry(...size),color,pos,ink)
// Back faces expanded along normals in screen space keep the contour fine in close-ups.
export function outline(obj,px=2.3,color=0x221b22){
  const mat=new T.ShaderMaterial({
    uniforms:{ink:{value:new T.Color(color)},width:{value:px}},
    side:T.BackSide,
    vertexShader:`
    uniform float width;
    void main(){
      vec4 p=projectionMatrix*modelViewMatrix*vec4(position,1.);
      vec3 n=normalMatrix*normal;
      p.xy+=n.xy/max(.01,length(n.xy))*p.w*width*2./vec2(1080.,1920.);
      gl_Position=p;
    }`,
    fragmentShader:`
    uniform vec3 ink;
    void main(){
      gl_FragColor=vec4(ink,1.);
      #include <colorspace_fragment>
    }`
  })
  const hull=new T.Mesh(obj.geometry,mat)
  hull.layers.set(1)
  obj.add(hull)
  return obj
}
export const rounded=(parent,size,r,color,pos)=>outline(solid(parent,new RoundedBoxGeometry(...size,2,r),color,pos,false))
export function rod(parent,a,b,r,color,ink=true){
  const start=new T.Vector3(...a),end=new T.Vector3(...b)
  const dir=end.clone().sub(start)
  const obj=solid(parent,new T.CylinderGeometry(r,r,dir.length(),16),color,start.lerp(end,.5).toArray(),false)
  obj.quaternion.setFromUnitVectors(new T.Vector3(0,1,0),dir.normalize())
  return ink?outline(obj,1.8):obj
}
export function lights(world,span=9){
  const sun=new T.DirectionalLight(0xfff3e2,1.35)
  sun.position.set(-5,9,4)
  sun.castShadow=true
  Object.assign(sun.shadow.camera,{left:-span,right:span,top:span,bottom:-span,near:.1,far:40})
  sun.shadow.camera.updateProjectionMatrix()
  sun.shadow.mapSize.set(2048,2048)
  sun.shadow.normalBias=.025
  sun.shadow.bias=-.0006
  world.add(sun,new T.HemisphereLight(0xffffff,0xe2d8d4,2.05))
  return sun
}
export function projected(obj,cam,offset=[0,0,0]){
  const v=obj.localToWorld(new T.Vector3(...offset)).project(cam)
  return [(1+v.x)*540,(1-v.y)*960]
}
export function label(c,text,x,y,size=134,color='#ffc335',scale=1){
  c.save()
  c.translate(x,y)
  c.font=size+'px Label'
  const k=Math.min(1,940/c.measureText(text).width)*scale
  c.scale(k,k)
  c.lineJoin='round'
  c.textAlign='center'
  c.lineWidth=size*.165
  c.strokeStyle='#1f171c'
  c.fillStyle=color
  c.strokeText(text,0,size*.41)
  c.strokeText(text,0,size*.35)
  c.fillText(text,0,size*.35)
  c.restore()
}
export function arrow(c,a,b,color='#57c4ff',width=22){
  const l=Math.hypot(b[1]-a[1],b[0]-a[0])
  if(l<1)return
  c.save()
  c.translate(...a)
  c.rotate(Math.atan2(b[1]-a[1],b[0]-a[0]))
  const w=Math.min(l/4,width)
  c.beginPath()
  for(const [x,y] of [[0,-.5],[l-2*w,-.5],[l-2*w,-1.3],[l,0],[l-2*w,1.3],[l-2*w,.5],[0,.5]]) c.lineTo(x,y*w)
  c.closePath()
  c.strokeStyle='#211c25'
  c.lineJoin='round'
  c.lineWidth=6
  c.stroke()
  c.fillStyle=color
  c.fill()
  c.restore()
}
export function caption(c,f,rows){
  const row=rows.find(([a,b])=>f>=a&&f<b)
  if(!row)return
  const [a,b,text,split]=row
  c.save()
  c.font='84px Speech'
  const width=c.measureText(text).width
  if(width>925) throw Error('Split long caption at frame '+a+' ('+text+')')
  c.lineWidth=11
  c.lineJoin='round'
  c.strokeStyle='#140f14'
  c.fillStyle='white'
  const x=540-width/2
  function token(word,left,start){
    if(f<start)return
    const w=c.measureText(word).width
    const k=[.82,.95,1.015][f-start]??1
    c.save()
    c.translate(left+w/2,1314)
    c.scale(k,k)
    c.strokeText(word,-w/2,30)
    c.fillText(word,-w/2,30)
    c.restore()
  }
  if(split!==undefined){
    const at=text.indexOf(' ')
    token(text.slice(0,at),x,a)
    token(text.slice(at+1),x+c.measureText(text.slice(0,at+1)).width,split)
  }else token(text,x,a)
  c.restore()
}
export const pop=(t,start)=>ease(t,start,start+.11)*1.075-ease(t,start+.11,start+.2)*.075
// A texture drawn with the 2D canvas: canvasTex(256, 256, (c, w, h) => { c.fillStyle = '#c98'; c.fillRect(0, 0, w, h) })
export function canvasTex(w, h, draw, repeat = null) {
  const cn = document.createElement('canvas')
  cn.width = w
  cn.height = h
  draw(cn.getContext('2d'), w, h)
  const map = new T.CanvasTexture(cn)
  map.colorSpace = T.SRGBColorSpace
  map.anisotropy = 4
  if (repeat) {
    map.wrapS = map.wrapT = T.RepeatWrapping
    map.repeat.set(...repeat)
  }
  return map
}
// The same random numbers on every run (never Math.random in a scene): const rnd = seeded(7); rnd() -> 0..1
export function seeded(seed = 1) {
  let s = seed % 2147483647 || 1
  return () => (s = (s * 16807) % 2147483647) / 2147483647
}
// A soft dark patch under something that sits on the ground, so it never looks like it floats.
export function contact(parent, radius, xyz, opacity = 0.28) {
  const m = new T.Mesh(new T.CircleGeometry(radius, 32), new T.MeshBasicMaterial({color: 0x000000, transparent: true, opacity, depthWrite: false}))
  m.rotation.x = -Math.PI / 2
  m.position.set(xyz[0], xyz[1] + 0.003, xyz[2])
  parent.add(m)
  return m
}
// Move the sun and its shadow box with the action: aim(sun, [x, y, z], span). Call it in pose() when the camera
// travels far or dives into a close-up, so close shadows stay sharp.
export function aim(sun, focus, span = 4) {
  if (!sun.target.parent) sun.parent?.add(sun.target)
  sun.target.position.set(...focus)
  sun.position.set(focus[0] - 5, focus[1] + 9, focus[2] + 4)
  const c = sun.shadow.camera
  if (c.right !== span) {
    Object.assign(c, {left: -span, right: span, top: span, bottom: -span})
    c.updateProjectionMatrix()
  }
}
