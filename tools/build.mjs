import {build} from 'esbuild';
const dev=process.argv.includes('--dev');
await build({entryPoints:process.argv.slice(2).filter(x=>!x.startsWith('--')).length?process.argv.slice(2).filter(x=>!x.startsWith('--')):['src/client/main.js'],bundle:true,format:'esm',minify:!dev,sourcemap:false,outdir:'public/lib',entryNames:'[name]',legalComments:'none',target:'es2022',alias:{postprocessing:'./tools/stub/postprocessing.js'},logLevel:'warning'});
