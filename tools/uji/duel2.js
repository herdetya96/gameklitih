const {open}=require('./dev.js');(async()=>{const {p,close}=await open('index.html',{width:1000,height:620});const errs=[];p.on('pageerror',e=>errs.push(e.message));await p.evaluate(()=>window.__fixed=1);await p.waitForSelector('body[data-ready]',{timeout:80000});await p.evaluate(()=>{__g.stop();__g.level=2});await p.click('#b-start');await p.click('#s-go');
const run=(n,js)=>p.evaluate(([n,js])=>{window.__dt=1/30;const r=js?eval(js):0;for(let i=0;i<n;i++){window.__norender=i<n-1;__g.frame(i)}window.__dt=0;return r},[n,js||'']);const shot=i=>p.screenshot({path:__dirname+'/hasil/e'+i+'.png'});
await run(75);await p.evaluate(()=>dispatchEvent(new KeyboardEvent('keydown',{code:'KeyW'})));
const place=side=>p.evaluate(side=>{const g=__g.gangs.find(q=>q.state!=='stop'&&q.state!=='down'),P=__g.p;if(g.state==='cruise'&&g.real)g.reveal();const y=g.f.yaw;P.yaw=y;P.v=g.f.speed;P.x=g.x+Math.cos(y)*side;P.z=g.z-Math.sin(y)*side;g.kick=-99;g.swing=1;P.hp=100;P.hurt=0},side);
// kick them toward the pavement until something stops them
await place(-1.4);const log=[];for(let k=0;k<7;k++){const s=await p.evaluate(()=>{const g=__g.gangs[0];return g?[g.state,Math.round(g.bal),__g.score,document.getElementById('toast').textContent]:0});log.push(s);if(!s||s[0]!=='flee')break;await place(-1.4);await run(9,"__g.fight.cd=0;__g.fight.strike(true)");if(k==0)await shot(0);await run(16)}
console.log(JSON.stringify(log));await shot(1);
if(await p.evaluate(()=>__g.gangs[0].state==='flee'))await run(1,"__g.drop(__g.gangs[0],1,'pukul')");
await p.evaluate(()=>{dispatchEvent(new KeyboardEvent('keyup',{code:'KeyW'}));__g.p.v=0});await run(110,"__g.p.v=0");
const b=await p.evaluate(()=>{const g=__g.gangs[0];return [g.x,g.z,g.state,g.rig.root.position.x,g.rig.root.position.z]});console.log(b);
await p.evaluate(([x,z])=>{const c=__g.cam;c.position.set(x+4.5,1.9,z+4.5);c.lookAt(x,.6,z);c.fov=48;c.updateProjectionMatrix();window.__norender=0;__g.city.last.x=1e9;__g.render();__g.render();document.getElementById('hud').style.visibility='hidden'},b);await shot(2);
await p.evaluate(()=>document.getElementById('hud').style.visibility='');
await p.evaluate(()=>{__g.p.v=11});await run(20,"__g.crash()");await run(30);await shot(3);
await run(140);const w=await p.evaluate(()=>{const g=__g.gangs.find(q=>q.state==='cruise');if(!g)return 'none';g.real=false;const s=__g.score,P=__g.p,y=g.f.yaw;P.yaw=y;P.v=6;P.x=g.x+Math.cos(y)*1.4;P.z=g.z-Math.sin(y)*1.4;window.__dt=1/30;window.__norender=1;__g.frame(1);__g.fight.cd=0;__g.fight.strike(false);for(let i=0;i<9;i++)__g.frame(i);return [s,__g.score,g.state,g.id,document.getElementById('toast').textContent]});console.log(JSON.stringify(w),errs);await close()})().catch(e=>{console.error(e.message);process.exit(1)});
