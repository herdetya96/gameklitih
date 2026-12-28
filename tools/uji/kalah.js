const {open}=require('./dev.js');(async()=>{const {p,close}=await open('index.html',{width:400,height:260});const errs=[];p.on('pageerror',e=>errs.push(e.message));await p.evaluate(()=>window.__fixed=1);await p.waitForSelector('body[data-ready]',{timeout:60000});await p.evaluate(()=>__g.stop());
const run=n=>p.evaluate(n=>{window.__dt=1/30;window.__norender=1;for(let i=0;i<n;i++)__g.frame(i);window.__dt=0},n);const mode=()=>p.evaluate(()=>__g.mode);
await p.click('#b-start');await p.click('#s-go');await run(30);
if(process.argv[2]==='jatuh')await p.evaluate(()=>{__g.p.falls=3;__g.p.v=12;__g.crash()});
let t=0;while(await mode()==='play'&&t<14000){const n=process.argv[2]==='jatuh'?12:300;await run(n);t+=n}
console.log(process.argv[2],await mode(),'setelah',(t/30).toFixed(1),'dtk game |',(await p.textContent('#result')).replace(/\s+/g,' ').slice(0,220),errs);await close()})().catch(e=>{console.error(e.message);process.exit(1)});
