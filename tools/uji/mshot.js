// hero, klitih and parked bikes from close up
const {open}=require('./dev.js');(async()=>{const {p,close}=await open('index.html',{width:900,height:600});const errs=[];p.on('pageerror',e=>errs.push(e.message));p.on('console',m=>/Motor beli/.test(m.text())&&errs.push(m.text()));await p.evaluate(()=>window.__fixed=1);await p.waitForSelector('body[data-ready]',{timeout:60000});await p.evaluate(()=>{__g.stop();__g.level=2});await p.click('#b-start');await p.click('#s-go');await p.evaluate(()=>document.getElementById('hud').style.visibility='hidden');
const shot=async(i,[x,z,y,v],cam,fov=38,g=false)=>{await p.evaluate(([x,z,y,v,cam,fov,g])=>{window.__dt=1/30;window.__norender=1;if(g&&!__g.gangs.length)__g.call();for(let k=0;k<45;k++){Object.assign(__g.p,{x,z,yaw:y,v,hp:100,down:0});if(g)for(const [i,q] of __g.gangs.entries()){q.f.x=x+Math.cos(y)*(-1.9-i*1.5);q.f.z=z+.6*i;q.f.yaw=y;q.x=q.f.x;q.z=q.f.z}__g.frame(k)}if(g)for(const [i,q] of __g.gangs.entries()){q.rig.pose(x+Math.cos(y)*(-1.9-i*1.5),z+.6*i,y,0,0,0,.01)}const c=__g.cam;c.position.set(...cam.slice(0,3));c.lookAt(...cam.slice(3,6));c.fov=fov;c.updateProjectionMatrix();window.__norender=0;__g.city.last.x=1e9;__g.render();__g.render();window.__dt=0},[x,z,y,v,cam,fov,g]);await p.screenshot({path:`${__dirname}/hasil/ms${i}.png`})};
const w=process.argv[2]||'abcd',H=[-3.4,-253,0,0];
if(w.includes('a'))await shot(0,H,[-6.2,1.25,-251.7,-3.5,.72,-253]);
if(w.includes('b'))await shot(1,H,[-1.3,1.25,-250.9,-3.4,.75,-253]);
if(w.includes('c'))await shot(2,H,[-5.0,1.5,-255.6,-3.4,.75,-253]);
if(w.includes('d'))await shot(3,[1.5,-253,0,0],[-1.5,1.35,-249.0,-1.0,.75,-253],46,true);
if(w.includes('e'))await shot(4,H,[-2.62,1.55,-252.15,-3.4,1.10,-252.75],34);
if(w.includes('f'))await shot(5,[1.5,-253,0,0],[1.6,1.5,-256.0,-.8,.8,-252.8],40,true);
if(w.includes('g'))await shot(6,[128.6,-300,3.14,0],[125.6,1.25,-253.6,122.7,.55,-256.6],50);
if(w.includes('h'))await shot(7,[128.6,-262,3.14,0],[125.4,1.0,-259.5,122.7,.6,-257.5],50);
if(w.includes('i'))await shot(8,[1.5,-253,0,0],[-.6,2.0,-245.6,-2.2,.6,-253],46,true);
if(w.includes('j'))await shot(9,[128.6,-262,3.14,0],[127.4,1.6,-259.5,122.4,.5,-255.6],58);
if(errs.length)console.log(errs);await close()})().catch(e=>{console.error(e.message);process.exit(1)});
