// di bawah 30 km/jam tabrakan tidak boleh menjatuhkan Mas Jaga, juga saat tenaga hampir habis
const {open}=require('./dev.js');(async()=>{const {p,close}=await open('index.html',{width:300,height:200});await p.waitForSelector('body[data-ready]',{timeout:60000});await p.evaluate(()=>{__g.stop();window.__norender=1});await p.click('#b-start');await p.click('#s-go');
console.log(JSON.stringify(await p.evaluate(()=>{const g=__g,P=g.p,o={};window.__dt=1/60;const reset=(x,z,yaw,v,hp)=>{g.gangs.forEach(q=>q.gone=true);Object.assign(P,{x,z,yaw,v,hp,hurt:0,down:0,falls:0,w:0,push:0,slip:0});if(g.hero.bodies)g.hero.remount()};
for(const [n,hp] of [['penuh',100],['tipis',8]])for(const v of [3,5,7,8,10,13]){const r=[];
 // tembok: cari sisi gedung tegak lurus di depan
 let w=null;for(const e of [[-2,-205,Math.PI/2],[-2,-205,-Math.PI/2],[2,-100,-Math.PI/2],[2,-100,Math.PI/2],[-440,80,Math.PI/2]]){const [x,z,y]=e;let d=0;while(d<40&&!g.city.col.hits(x+Math.sin(y)*d-.3,z-.3,x+Math.sin(y)*d+.3,z+.3,()=>true))d+=.5;if(d<40){w=[x+Math.sin(y)*(d-3),z,y];break}}
 reset(...w,v,hp);for(let i=0;i<60;i++){if(i<3)P.v=v;g.frame(1);if(P.falls)break}r.push('tembok '+(P.falls?'JATUH':'aman '+(P.hp|0)));
 // mobil berhenti di depan
 let t=g.traffic.list.find(t=>/mobil/.test(t.n)&&t.f.e&&t.far<200&&t.f.speed>0);if(t){const y=t.f.yaw;reset(t.f.x-Math.sin(y)*8,t.f.z-Math.cos(y)*8,y,v,hp);for(let i=0;i<150;i++){t.f.speed=0;t.hit=1;if(!P.falls&&i<140&&P.v>v*.8||i<3)P.v=v;g.frame(1);if(P.falls)break;if(P.hp<hp-1)break}r.push('mobil '+(P.falls?'JATUH':'aman '+(P.hp|0)))}
 o[n+' '+Math.round(v*3.6)+' km/j']=r.join(', ')}return o}),null,1));await close()})().catch(e=>{console.error(e.message);process.exit(1)});
