// Assemble un déploiement Vercel autonome dans vercel-out/ après `npm run build`.
import {build} from 'esbuild'
import {execSync} from 'node:child_process'
import {rmSync,mkdirSync,cpSync,writeFileSync} from 'node:fs'
const commit=process.env.BREVANE_COMMIT||(()=>{try{return execSync('git rev-parse --short HEAD',{stdio:['ignore','pipe','ignore']}).toString().trim()}catch{return 'export'}})()
rmSync('vercel-out',{recursive:true,force:true})
mkdirSync('vercel-out/api',{recursive:true})
cpSync('public','vercel-out/public',{recursive:true})
cpSync('dist/index.html','vercel-out/public/index.html')
cpSync('dist/assets','vercel-out/public/assets',{recursive:true})
for(const route of ['data','run','review','version','import','plan','journal','cycle','renewals','account','voice']){
 await build({stdin:{contents:"import {handle} from './worker.js'\nconst go=r=>handle(r,process.env)\nexport const GET=go\nexport const POST=go\n",resolveDir:'.',loader:'js'},
  outfile:'vercel-out/api/'+route+'.js',bundle:true,format:'esm',platform:'node',target:'node20',minify:true,
  define:{__COMMIT__:JSON.stringify(commit),__BUILT__:JSON.stringify(new Date().toISOString())}})
}
writeFileSync('vercel-out/package.json',JSON.stringify({name:'brevane-pilotage',private:true,type:'module'}))
writeFileSync('vercel-out/vercel.json',JSON.stringify({crons:[{path:'/api/renewals',schedule:'15 6 * * *'}],framework:null,buildCommand:'',installCommand:'',outputDirectory:'public',functions:{'api/*.js':{maxDuration:60}},headers:[{source:'/(.*)',headers:[{key:'X-Content-Type-Options',value:'nosniff'},{key:'Referrer-Policy',value:'no-referrer'}]}]},null,1))
writeFileSync('vercel-out/.vercelignore','.env*\n')
console.log('vercel-out prêt ·',commit)
