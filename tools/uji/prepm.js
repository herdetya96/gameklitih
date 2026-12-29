// prep screen on phones: size, overflow, reachability; old-save migration; outro by touch
const {open}=require('./devp.js');(async()=>{const {p,close}=await open('index.html',{width:390,height:844});const errs=[];p.on('pageerror',e=>errs.push(e.message));
await p.evaluate(()=>{window.__fixed=1;document.documentElement.requestFullscreen=null});await p.waitForSelector('body[data-ready]',{timeout:50000});await p.evaluate(()=>{__g.stop();__g.level=2});
const chk=()=>p.evaluate(()=>{const s=document.getElementById('shop'),g=document.getElementById('s-go').getBoundingClientRect();return {lebar:s.scrollWidth<=s.clientWidth,tombolTerlihat:g.top>=0&&g.bottom<=innerHeight,kecil:[...s.querySelectorAll('button')].map(b=>Math.round(b.getBoundingClientRect().height)).filter(h=>h<40).length,vp:innerWidth+'x'+innerHeight}});
await p.evaluate(()=>document.getElementById('b-start').click());await p.waitForTimeout(300);console.log(JSON.stringify(await chk()));await p.screenshot({path:__dirname+'/hasil/pm0.png'});
await p.evaluate(()=>{document.getElementById('shop').scrollTop=9999});await p.waitForTimeout(150);await p.screenshot({path:__dirname+'/hasil/pm1.png'});
await p.setViewportSize({width:844,height:390});await p.waitForTimeout(400);console.log(JSON.stringify(await chk()));await p.screenshot({path:__dirname+'/hasil/pm2.png'});
await p.setViewportSize({width:390,height:844});await p.evaluate(()=>document.getElementById('s-go').click());
const run=n=>p.evaluate(n=>{window.__dt=1/30;window.__norender=1;for(let i=0;i<n-1;i++)__g.frame(i);window.__norender=0;__g.frame(1);window.__dt=0},n);
await run(20);await p.evaluate(()=>__g.finish(true));await run(150);await p.waitForTimeout(1400);await p.screenshot({path:__dirname+'/hasil/pm3.png'});
const t0=await p.evaluate(()=>__g.outro.t);await p.touchscreen.tap(195,250).catch(e=>console.log('tap',e.message));const t1=await p.evaluate(()=>__g.outro.t);await run(25);console.log('ketuk mempercepat',t0.toFixed(1),'->',t1.toFixed(1),await p.evaluate(()=>__g.mode),errs);await close()})().catch(e=>{console.error(e.message);process.exit(1)});
