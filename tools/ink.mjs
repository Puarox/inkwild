// Dependency-free JSON in/out. Run from any working directory.
import {readFileSync,writeFileSync} from 'node:fs';
import {createRequire} from 'node:module';
import {deflateSync,crc32} from 'node:zlib';
const require=createRequire(import.meta.url);
globalThis.window=globalThis;
globalThis.PixelKit=require('../js/pixel-kit.js');
for(const file of ['data','world','forge-core','level-kit'])require('../js/'+file+'.js');
const F=IW.Forge,L=LevelKit,P=PixelKit;
const help={commands:['catalog','level','arena','inspect','check','sprite','png','batch'],level:{style:L.styles,tiles:L.tiles,stamps:L.stamps,ops:['rect','line','fill','stamp','spawn','decor'],example:{style:'ridge',seed:123,ops:[{op:'spawn',x:30,y:44}]},battleReady:'Flatten with arena, then call check; do not put platforms or pillars inside the 33-tile arena.'},sprite:{kind:P.kinds,families:P.families,ops:['pixel','line','rect','fill','palette','mirror'],example:{kind:'sword',seed:1,ops:[{op:'mirror',axis:'x'}]}},usage:'node tools/ink.mjs COMMAND [input.json|-] [output|-] [base.json]'};
function png(doc){
  const {rows,palette}=P.validate(doc),w=rows[0].length,h=rows.length;
  const raw=Buffer.alloc(h*(w*4+1)),head=Buffer.alloc(13);
  head.writeUInt32BE(w);head.writeUInt32BE(h,4);head[8]=8;head[9]=6;
  rows.forEach((row,y)=>{for(let x=0;x<w;x++)if(row[x]!=='.')raw.writeUInt32BE(parseInt(palette[row[x]].slice(1)+'ff',16),y*(w*4+1)+1+x*4)});
  function chunk(type,bytes){
    const out=Buffer.alloc(bytes.length+12);out.writeUInt32BE(bytes.length);out.write(type,4);bytes.copy(out,8);out.writeUInt32BE(crc32(out.subarray(4,-4)),out.length-4);return out;
  }
  return Buffer.concat([Buffer.from('89504e470d0a1a0a','hex'),chunk('IHDR',head),chunk('IDAT',deflateSync(raw)),chunk('IEND',Buffer.alloc(0))]);
}
const read=file=>JSON.parse(readFileSync(file==='-'?0:file,'utf8').replace(/^\uFEFF/,''));
function run(command,spec,base){
  switch(command){
    case 'catalog':return help;
    case 'sprite':{
      if(Array.isArray(spec))spec={ops:spec};
      if(!spec||typeof spec!=='object'||Object.keys(spec).some(k=>!['kind','seed','width','height','palette','ops'].includes(k)))throw Error('Unknown sprite options');
      if(base&&Object.keys(spec).some(k=>k!=='ops'))throw Error('For an existing sprite pass only ops');
      return P.edit(base?P.validate(base):P.generate(spec),spec.ops===undefined?[]:spec.ops);
    }
    case 'level':{
      const map=L.recipe(spec,base?F.importObject(base):null);return F.exportObject(map);
    }
    case 'arena':return F.exportObject(L.arena(F.importObject(spec)));
    case 'check':case 'inspect':{
      if(spec.format==='ink-sprite/1'){
        const {rows,palette}=P.validate(spec);return {ok:true,width:rows[0].length,height:rows.length,colors:Object.keys(palette).length,...(command==='inspect'?{rows,palette}:{})};
      }
      const result=L.inspect(F.importObject(spec),base);
      if(command==='check'&&result.warnings.length)throw Error(result.warnings.join('; '));
      return command==='check'?{ok:true,spawn:result.spawn}:result;
    }
    case 'png':return png(spec);
    case 'batch':{
      if(!Array.isArray(spec)||spec.length>100)throw Error('Expected up to 100 jobs');
      return spec.map(({command,input,base},i)=>{try{if(!['level','sprite','check','inspect','arena'].includes(command))throw Error('Unknown batch command');return run(command,input,base)}catch(e){throw Error(`batch[${i}]: ${e.message}`)}});
    }
    default:throw Error(help.usage);
  }
}
try{
  const [command='catalog',input='-',output='-',base]=process.argv.slice(2);
  if(![...help.commands,'arena'].includes(command))throw Error(help.usage);
  const result=run(command,command==='catalog'?null:read(input),base?read(base):undefined);
  const data=Buffer.isBuffer(result)?result:JSON.stringify(result,null,result.format==='ink-sprite/1'?2:0)+'\n';
  if(output==='-')process.stdout.write(data);else writeFileSync(output,data);
}catch(error){process.stderr.write(JSON.stringify({ok:false,error:error.message})+'\n');process.exitCode=1;}
