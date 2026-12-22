import {build} from 'esbuild';import fs from 'fs';import {createHash} from 'crypto';
const dev=process.argv.includes('--dev'),named=process.argv.slice(2).filter(x=>!x.startsWith('--'));
// every build gets its own number, so a browser never mixes a kept file from an older version with a new one
const h=createHash('sha1'),walk=d=>{for(const f of fs.readdirSync(d,{withFileTypes:true}).sort((a,b)=>a.name<b.name?-1:1)){const p=d+'/'+f.name;f.isDirectory()?walk(p):h.update(p).update(fs.readFileSync(p));}};walk('src');walk('public/assets');h.update(fs.readFileSync('public/style.css'));const v=h.digest('hex').slice(0,8);
await build({entryPoints:named.length?named:['src/client/main.js'],bundle:true,format:'esm',minify:!dev,sourcemap:false,outdir:'public/lib',entryNames:'[name]',legalComments:'none',target:'es2022',logLevel:'warning',define:{__VERSION__:JSON.stringify(v)}});
fs.writeFileSync('public/version.txt',v+'\n');fs.writeFileSync('public/index.html',fs.readFileSync('public/index.html','utf8').replace(/(style\.css|lib\/main\.js)(\?v=\w+)?"/g,`$1?v=${v}"`));
