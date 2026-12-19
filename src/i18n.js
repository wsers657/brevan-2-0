import strings from './en.json'

// The data contracts use French status values. Translate visible text only.
// A complete phrase always takes precedence over reusable pieces of a sentence.
export const locale = () => document.documentElement.lang === 'fr' ? 'fr-FR' : 'en-GB'
const byLength = (a,b) => b.length-a.length
const fragments = Object.keys(strings)
 .filter(key=>key.length>=3&&!key.includes('\n'))
 .sort(byLength)
 .map(key=>key.replace(/[.*+?^${}()|[\]\\]/g,'\\$&'))
const matcher = new RegExp('(?<![\\p{L}\\p{N}_])(?:'+fragments.join('|')+')(?![\\p{L}\\p{N}_])','gu')
const dateFormatter = new Intl.DateTimeFormat('en-GB',{day:'numeric',month:'short',year:'numeric',timeZone:'UTC'})
const cashFormatter = new Intl.NumberFormat('en-IE',{style:'currency',currency:'EUR'})

function displayNumbers(value){
 return value.replace(/\b(\d{2})\/(\d{2})\/(20\d{2})\b/g,(_,day,month,year)=>dateFormatter.format(Date.UTC(+year,+month-1,+day)))
  .replace(/\b(\d[\d\u202f\u00a0 ]*,\d\d)\s*€/g,(_,n)=>cashFormatter.format(Number(n.replace(/\s/g,'').replace(',','.'))))
  .replace(/\b(\d[\d\u202f\u00a0 ]*)\s*€/g,(_,n)=>'€'+Number(n.replace(/\s/g,'')).toLocaleString('en-IE'))
  .replace(/\bHT\b/g,'excl. VAT').replace(/\bTTC\b/g,'incl. VAT')
}

// No substitution is made inside reference codes, URLs, CSS classes or API values.
export function t(value){
 if(typeof value!=='string'||locale()==='fr-FR'||!value.trim())return value
 const clean=value.trim()
 if(Object.hasOwn(strings,clean))return value.replace(clean,()=>strings[clean])
 if(/^https?:/.test(clean))return value
 if(/^\d{2}\/\d{2}\/20\d{2}$/.test(clean))return displayNumbers(value)
 if(/^[A-Z0-9._/-]+$/.test(clean))return value
 return displayNumbers(value.replace(matcher,match=>strings[match]))
}
export function localizeProps(type,props){
 if(!props||(typeof type!=='string'&&typeof type!=='symbol'))return props
 if(type==='code'||type==='pre'||props.translate==='no')return props
 const result={...props}
 if(typeof props.children==='string')result.children=t(props.children)
 else if(Array.isArray(props.children))result.children=props.children.map(child=>t(child))
 for(const key of ['aria-label','title','placeholder','alt']){
  if(typeof props[key]==='string')result[key]=t(props[key])
 }
 return result
}
