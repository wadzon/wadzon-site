import * as T from './three.js'
import {sample} from './texture.js'
const $=id=>document.getElementById(id), canvas=document.querySelector('canvas'),pi=Math.PI
let timer
function notice(s,delay=3000){clearTimeout(timer);$('message').textContent=s;$('message').hidden=!s;if(delay)timer=setTimeout(()=>notice('',0),delay)}
async function open(){
 const secret=location.hash.slice(1)
 if(!secret)throw Error('Открой личную ссылку целиком, вместе с ключом после #.')
 const key=await crypto.subtle.importKey('raw',Uint8Array.from(atob(secret.replaceAll('-','+').replaceAll('_','/')),c=>c.charCodeAt(0)),'AES-GCM',false,['decrypt'])
 const bytes=new Uint8Array(await (await fetch('./plan.bin',{cache:'no-cache'})).arrayBuffer())
 const data=await crypto.subtle.decrypt({name:'AES-GCM',iv:bytes.slice(0,12)},key,bytes.slice(12))
 return JSON.parse(new TextDecoder().decode(data))
}
open().then(start,e=>notice(e.message.startsWith('Открой')?e.message:'Не удалось открыть план. Проверь личную ссылку и подключение.',0)).catch(e=>{console.error(e);notice('Для просмотра нужен браузер с WebGL 2. Попробуй Chrome или Safari.',0)})
async function start(rooms){
const renderer=new T.WebGLRenderer({canvas,antialias:true,alpha:true})
renderer.setPixelRatio(Math.min(2,devicePixelRatio))
const scene=new T.Scene(),map=new T.OrthographicCamera(-6,6,4,-4,.01,60),eye=new T.PerspectiveCamera(73,1,.025,45)
const sun=new T.DirectionalLight(0xfff5df,1.22);sun.position.set(-4,7,-5)
scene.add(sun,new T.HemisphereLight(0xfffcf8,0xdecdbb,2.14))
const shell=new T.Group(),ceil=new T.Group();scene.add(shell,ceil)
const cube=new T.BoxGeometry(),mats={},materials=[],records={},tags=[],portals=[],loader=new T.TextureLoader()
const mat=color=>mats[color]??=new T.MeshLambertMaterial({color})
function box(parent,x,y,z,w,h,d,m){
 const o=new T.Mesh(cube,typeof m==='string'?mat(m):m);o.position.set(x,y,z);o.scale.set(w,h,d);parent.add(o);return o
}
function face(parent,w,h,m,x,y,z,flat=false,left=0,bottom=0,span=w){
 const g=new T.PlaneGeometry(w,h,Math.ceil(w*9),Math.ceil(h*9)),uv=g.attributes.uv,colors=[]
 for(let j=0;j<uv.count;j++){
 const u=left+uv.getX(j)*w,v=bottom+uv.getY(j)*h
 uv.setXY(j,u,v)
 const edge=Math.max(0,Math.min(u,span-u,v,(flat?h:2.5)-v))
 const a=(1-.24*Math.exp(-edge*9)-.1*Math.exp(-edge*2))*(flat?1-.19*v/h:.85+.15*Math.sin(v))
 colors.push(a,a,a)
}
g.setAttribute('color',new T.Float32BufferAttribute(colors,3));m.vertexColors=true
 const o=new T.Mesh(g,m);if(flat)o.rotation.x=-pi/2;o.position.set(x,y,z);parent.add(o);return o
}
function wood(){
 const c=document.createElement('canvas');c.width=c.height=768;let ctx=c.getContext('2d')
 for(let j=0;j<12;j++)for(let i=-1;i<2;i++){
 let x=i*384+j%3*128,y=j*64
 ctx.fillStyle='hsl(32 34% '+(73+Math.random()*7)+'%)';ctx.fillRect(x,y,384,64)
 for(let k=0;k<200;k++){ctx.fillStyle=Math.random()>.5?'#633d1710':'#ffffff21';ctx.fillRect(x+Math.random()*280,y+Math.random()*64,Math.random()*104,1)}
 ctx.strokeStyle='#48301d33';ctx.strokeRect(x,y,384,64)}
 return repeat(new T.CanvasTexture(c),2,0)
}
function repeat(tex,size,angle){tex.wrapS=tex.wrapT=T.RepeatWrapping;tex.colorSpace=T.SRGBColorSpace;tex.repeat.setScalar(1/size);tex.rotation=angle*pi/2;tex.anisotropy=4;return tex}
const oak=wood(),base=[],groups=rooms.map((r,i)=>i===4?3:i)
let active=0,mode='wall',walking=false,yaw=0,pitch=0,dirty=true
const label=['Большая','Малая','Кухня','Прихожая','','Ванная','WC','Балкон']
rooms.forEach(([name,x,z,w,d,a,holes],i)=>{
 const index=groups[i],bal=i===7,H=bal?1.06:2.5
 if(i===index){
 $('room').add(new Option(name,i))
 const b=document.createElement('button');b.textContent=label[i]||name;b.onclick=()=>select(i,true);$('tags').append(b);tags[i]=b
 base[i]={wall:['#f5f0e5','#f4f2e9','#eef2e7','#f7f3e8',0,'#e1ede8','#eceae2','#f8f6ea'][i],floor:i>=5?'#d4d0c4':'#ffffff'}
 for(const kind of ['wall','floor'])materials[i+kind]=new T.MeshLambertMaterial({color:base[i][kind],map:kind==='floor'&&i<5?oak:null})
 }
 const wall=materials[index+'wall'],floor=materials[index+'floor']
 face(scene,w,d,floor,x+w/2,0,z+d/2,true)
 if(!bal)box(ceil,x+w/2,2.53,z+d/2,w,.06,d,'#fcfbf7')
 const glow=new T.PointLight(0xfff5df,bal?0:1.55,5,1.5);glow.position.set(x+w/2,2.23,z+d/2);ceil.add(glow)
 for(const [side,X,Z,len,angle] of [['n',x,z,w,0],['s',x+w,z+d,w,pi],['l',x,z+d,d,pi/2],['r',x+w,z,d,-pi/2]]){
 const g=new T.Group();g.position.set(X,0,Z);g.rotation.y=angle;shell.add(g)
 function segment(l,r,b=0,t=H){
 if(r-l<.001||t-b<.001)return
 const c=(l+r)/2
 box(g,c,(t+b)/2,-.026,r-l,t-b,.052,'#59615b')
 face(g,r-l+.006,t-b+.006,wall,c,(b+t)/2,.006,false,l,b,len)
 if(!b){box(g,c,.048,.012,r-l,.096,.024,'#faf9f2');box(g,c,.009,.025,r-l,.018,.009,'#98897a')}
 }
 let last=0
 const openings=holes.filter(h=>h[0]===side).map(([,s,v,type])=>[side==='s'||side==='l'?len-s-v:s,v,type]).sort((a,b)=>a[0]-b[0])
 for(const [l,v,type] of openings){
 const r=l+v,c=l+v/2,window=type==='w',low=window?.82:0,top=window?2.16:2.1
 segment(last,l);last=r
 if(!bal)segment(l,r,top,H)
 if(window||type==='b'){
 if(window){segment(l,r,0,.82);box(g,c,.81,.032,v+.06,.045,.18,'#fffefa')}
 if(!bal){
 const glass=new T.MeshBasicMaterial({color:0xd9ecf4,transparent:type==='b'||i===0,opacity:.26})
 box(g,c,(top+low)/2,-.028,v,top-low,.014,glass)
 for(const u of window?[l+.03,c,r-.03]:[l+.03,r-.03])box(g,u,(top+low)/2,0,.064,top-low,.085,'#fffefa')
 for(const y of [low+.032,top-.032])box(g,c,y,0,v,.064,.08,'#fffefa')
 if(type==='b')g.remove(g.children.find(o=>o.material===glass))
 }
 }
 if(!window){
 if(type==='entry'){box(g,c,1.04,-.015,v,2.08,.04,'#916e51');box(g,r-.12,1,.04,.16,.03,.075,'#423e38')}
 else{
 const p=new T.Vector3(c,0,0).applyAxisAngle(new T.Vector3(0,1,0),angle).add(g.position)
 portals.push([p.x,p.z,side==='n'||side==='s',v])
 box(g,c,-.026,-.058,v,.05,.13,'#c4ae91'); if(!type){for(const u of [l,r])box(g,u,1.05,-.055,.038,2.1,.12,'#fffaf0');box(g,c,2.3,-.055,v,.41,.12,'#ede7db')}
 }
 if(!type||type==='entry'){
 for(const u of [l,r])box(g,u,1.05,0,.067,2.1,.108,'#fffaf0')
 box(g,c,2.08,0,v+.07,.076,.108,'#fffaf0')
 }}
 }
 segment(last,len)
 }
})
for(const [x,z] of [[1.48,.24],[4.42,.24],[7.7,1.8]]){
 const light=new T.PointLight(0xe4f6ff,1.35,5,1.6);light.position.set(x,1.6,z);ceil.add(light)
}
const sky=new T.Color('#ddecf2')
function resize(){
 const w=canvas.clientWidth,h=canvas.clientHeight;if(!w||!h)return
 renderer.setSize(w,h,false);eye.aspect=w/h;eye.updateProjectionMatrix()
 const width=Math.max(11.9,8*w/h);map.left=-width/2;map.right=width/2;map.top=width*h/w/2;map.bottom=-map.top
 map.position.set(5.2,18,8.6);map.lookAt(5.2,0,3.15);map.updateProjectionMatrix();map.updateMatrixWorld()
 tags.forEach((b,i)=>{const [,x,z,r,d]=rooms[i],p=new T.Vector3(x+r/2,0,z+d/2).project(map);b.style.left=(p.x+1)*50+'%';b.style.top=(1-p.y)*50+'%'})
 dirty=true
}
new ResizeObserver(resize).observe($('view'))
function select(i,go=false){
 active=groups[i];$('room').value=active
 const [,x,z,w,d,a]=rooms[active]
 $('area').textContent=a?a.toLocaleString('ru')+' м²':''
 tags.forEach((b,j)=>b.className=j===active?'on':'')
 if(go){eye.position.set(x+w*.49,1.54,z+d*.78);yaw=active===7?pi:active===6?-.78:active===0?.14:-.32;pitch=mode==='floor'?-.94:-.19;setWalk(true)}
 update()
}
function setWalk(v){
 walking=v;ceil.visible=v;shell.scale.y=v?1:.19;scene.background=v?sky:null
 $('tags').hidden=v;$('stick').hidden=!v;$('plan').className=v?'':'on';$('walk').className=v?'on':''
 $('tip').textContent=v?'Проведи, чтобы осмотреться':'Нажми на комнату, чтобы войти';$('tip').className=v?'walk':'';$('tip').hidden=false
 dirty=true
}
$('plan').onclick=()=>setWalk(false);$('walk').onclick=()=>select(active,true)
$('room').onchange=()=>select(+$('room').value,true)
function update(){
 const rec=records[active+mode]
 for(const k of ['wall','floor'])$(k).className=k===mode?'on':''
 $('shoot').lastChild.textContent=mode==='wall'?'Снять обои':'Снять пол'
 $('settings').hidden=!rec
 if(rec){$('scale').value=rec.size;$('thumb').src=rec.src}
 dirty=true
}
for(const k of ['wall','floor'])$(k).onclick=()=>{mode=k;if(walking)pitch=k==='floor'?-.94:-.19;update()}
let vx=0,vz=0,drag=null,keys=new Set()
canvas.onpointerdown=e=>{if(!walking)return;canvas.setPointerCapture(e.pointerId);drag=e;$('tip').hidden=true}
canvas.onpointermove=e=>{if(drag?.pointerId!==e.pointerId)return;yaw-=(e.clientX-drag.clientX)*.006;pitch=T.MathUtils.clamp(pitch-(e.clientY-drag.clientY)*.005,-1.47,1.42);drag=e;dirty=true}
canvas.onlostpointercapture=()=>drag=null
const stick=$('stick')
stick.onpointerdown=e=>{stick.setPointerCapture(e.pointerId);stick.onpointermove(e)}
stick.onpointermove=e=>{if(!stick.hasPointerCapture(e.pointerId))return;const b=stick.getBoundingClientRect(),x=e.clientX-b.left-52,z=e.clientY-b.top-52,n=Math.max(35,Math.hypot(x,z));vx=x/n;vz=z/n;$('knob').style.transform='translate('+vx*32+'px,'+vz*32+'px)'}
stick.onlostpointercapture=()=>{vx=vz=0;$('knob').style.transform=''}
window.onkeydown=e=>keys.add(e.code);window.onkeyup=e=>keys.delete(e.code);window.onblur=()=>{keys.clear();vx=vz=0}
function allowed(x,z){
 return rooms.some(([,a,b,w,d])=>x>a+.13&&x<a+w-.13&&z>b+.13&&z<b+d-.13)||portals.some(([a,b,h,v])=>Math.abs(x-a)<(h?v/2-.11:.24)&&Math.abs(z-b)<(h?.24:v/2-.11))
}
let last=0
function frame(t){
 const step=Math.min(.04,(t-last)/1000)*1.62;last=t
 if(walking){
 const dx=vx+keys.has('KeyD')-keys.has('KeyA'),dz=vz+keys.has('KeyS')-keys.has('KeyW'),p=eye.position
 if(dx||dz){
 let x=p.x+(dx*Math.cos(yaw)+dz*Math.sin(yaw))*step,z=p.z+(dz*Math.cos(yaw)-dx*Math.sin(yaw))*step
 if(allowed(x,p.z))p.x=x;if(allowed(p.x,z))p.z=z
 const i=rooms.findIndex(([,a,b,w,d])=>p.x>a&&p.x<a+w&&p.z>b&&p.z<b+d)
 if(i>=0&&groups[i]!==active)select(i)
 dirty=true
 }
 eye.rotation.set(pitch,yaw,0,'YXZ')
 }
 if(dirty){renderer.render(scene,walking?eye:map);dirty=false}
 requestAnimationFrame(frame)
}

const db=await new Promise(resolve=>{
 try{const req=indexedDB.open('wadzon-city-v1',1)
 req.onupgradeneeded=()=>req.result.createObjectStore('finish')
 req.onsuccess=()=>resolve(req.result);req.onerror=req.onblocked=()=>resolve(null)}catch{resolve(null)}
})
const ns=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(location.hash)))).join('-')+'/'
function save(k){
 if(!db)return notice('Память браузера недоступна. Изменения только до перезагрузки.',5000)
 try{
 const tx=db.transaction('finish','readwrite'),s=tx.objectStore('finish')
 if(records[k])s.put(records[k],ns+k);else s.delete(ns+k)
 tx.onabort=()=>notice('Не удалось сохранить. Проверь свободное место.',5000)
 tx.oncomplete=()=>notice('Сохранено в этом браузере',1600)
 }catch{notice('Не удалось сохранить в браузере')}
}
async function apply(k){
 const rec=records[k],m=materials[k],i=parseInt(k),kind=k.slice(String(i).length)
 const tex=rec?repeat(await loader.loadAsync(rec.src),rec.size/100,rec.angle):kind==='floor'&&i<5?oak:null
 if(records[k]!==rec){tex?.dispose();return}
 if(m.map&&m.map!==oak)m.map.dispose()
 m.color.set(rec?'#ffffff':base[i][kind]);m.map=tex;m.needsUpdate=true;dirty=true
}
if(db){const s=db.transaction('finish').objectStore('finish')
 for(const k in materials){const read=s.get(ns+k);read.onsuccess=()=>{if(read.result&&!records[k]){records[k]=read.result;apply(k);update()}}}}
let target
for(const [id,input] of [['shoot','camera'],['choose','file']]){
 $(id).onclick=()=>{target=[active,mode];$(input).click()}
 $(input).onchange=async e=>{
 const f=e.target.files[0];if(!f)return;e.target.value=''
 const [i,kind]=target||[active,mode],k=i+kind
 notice('Готовлю образец…',0)
 try{
 const src=await sample(f)
 records[k]={src,size:100,angle:0};await apply(k);mode=kind;select(i,true);if(kind==='floor')pitch=-.94
 save(k)
 }catch(e){console.error(e);notice('Не удалось прочитать фото. Попробуй JPEG или PNG.',4500)}
 }
}
function adjust(){const k=active+mode,r=records[k];if(!r)return;const tex=materials[k].map;if(tex&&tex!==oak)repeat(tex,r.size/100,r.angle);dirty=true}
$('scale').oninput=e=>{records[active+mode].size=+e.target.value;adjust()}
$('scale').onchange=()=>save(active+mode)
$('turn').onclick=()=>{const k=active+mode;records[k].angle=(records[k].angle+1)%4;adjust();save(k)}
$('clear').onclick=()=>{const k=active+mode;delete records[k];apply(k);save(k);update()}
$('panel').hidden=false;select(0);setWalk(false);resize();notice('',0);requestAnimationFrame(frame)
}



