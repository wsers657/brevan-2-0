import {build} from 'esbuild'
import {execSync} from 'node:child_process'
const commit=process.env.BREVANE_COMMIT||(()=>{try{return execSync('git rev-parse --short HEAD',{stdio:['ignore','pipe','ignore']}).toString().trim()}catch{return 'export'}})()
import {existsSync,readdirSync,readFileSync,writeFileSync,cpSync,mkdirSync} from 'node:fs'
const assets={'/':readFileSync('dist/index.html','utf8')}
for(const file of readdirSync('dist/assets'))if(/\.(js|css)$/.test(file))assets['/assets/'+file]=readFileSync('dist/assets/'+file,'utf8')
writeFileSync('data/assets.json',JSON.stringify(assets))
mkdirSync('dist/server',{recursive:true})
await build({entryPoints:['worker.js'],outfile:'dist/server/index.js',bundle:true,platform:'node',format:'esm',target:'es2022',minify:true,define:{__COMMIT__:JSON.stringify(commit),__BUILT__:JSON.stringify(new Date().toISOString())}})
for(const p of ['.openai/hosting.json','drizzle'])if(existsSync(p))cpSync(p,'dist/'+p,{recursive:true})
