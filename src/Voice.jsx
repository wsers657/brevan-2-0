import React,{useEffect,useRef,useState} from 'react'
import {Mic,Square,AudioLines,LoaderCircle} from 'lucide-react'
export function Voice({post,field}){
 const recording=useRef(null),input=useRef(null),timer=useRef(null),alive=useRef(true)
 const [active,A]=useState(false),[busy,B]=useState(false),[error,E]=useState(''),[note,N]=useState('')
 useEffect(()=>()=>{alive.current=false;clearTimeout(timer.current);release()},[])
 function release(){recording.current?.stream?.getTracks().forEach(t=>t.stop())}
 async function send(file){
  if(!file||!alive.current)return
  E('');N('');B(true)
  try{
   if(file.size>2500000)throw Error('Note trop longue. Utiliser un fichier de moins de 2,5 Mo.')
   const mime=file.type.split(';')[0].replace('audio/x-m4a','audio/mp4').replace('audio/x-wav','audio/wav')
   const clip=await new Promise((ok,no)=>{const reader=new FileReader();reader.onload=()=>ok(reader.result.split(',')[1]);reader.onerror=no;reader.readAsDataURL(file)})
   const r=await (await post('voice',{site:'Ensemble',flow:0,clip,mime})).json()
   if(!alive.current)return
   if(!r.text)throw Error('Aucun texte reconnu.')
   const area=input.current.form.elements.namedItem(field)
   const joined=(area.value+' '+r.text).trim()
   area.value=joined
   N(joined.length>600?'Relire et raccourcir à 600 caractères avant validation.':'Transcription ajoutée. Relire avant validation.')
  }catch(e){if(alive.current)E(e.message||'Transcription interrompue.')}
  finally{if(alive.current)B(false)}
 }
 async function start(){
  E('');N('')
  if(active){recording.current.stop();clearTimeout(timer.current);return}
  let stream
  try{
   if(!navigator.mediaDevices||!window.MediaRecorder)throw Error()
   stream=await navigator.mediaDevices.getUserMedia({audio:true})
   if(!alive.current){stream.getTracks().forEach(t=>t.stop());return}
   const r=recording.current=new MediaRecorder(stream),chunks=[]
   r.ondataavailable=e=>chunks.push(e.data)
   r.onstop=()=>{release();A(false);if(chunks.length)send(new Blob(chunks,{type:r.mimeType}))}
   r.start();A(true);timer.current=setTimeout(()=>{if(r.state==='recording')r.stop()},90000)
  }catch{stream?.getTracks().forEach(t=>t.stop());E('Micro indisponible. Autoriser le micro ou importer une note audio.')}
 }
 return <div className="full voice">
  <small>Dictée personnelle · 90 s maximum. Transcription via OpenAI, sans archivage audio par l’application. Utiliser des données de test.</small>
  <div className="rowActions"><button type="button" className="ghost" disabled={busy} onClick={start}>{busy?<LoaderCircle className="spin" size={14}/>:active?<Square size={14}/>:<Mic size={15}/>}{busy?'Transcription…':active?'Arrêter et transcrire':'Dicter'}</button>
  <button type="button" className="ghost" disabled={busy||active} onClick={()=>input.current.click()}><AudioLines size={15}/>Note audio</button></div>
  <input hidden ref={input} type="file" accept=".wav,.mp3,.ogg,.webm,.mp4,.m4a" onChange={e=>{send(e.target.files[0]);e.target.value=''}}/>
  {error&&<p role="alert">{error}</p>}{note&&<p>{note}</p>}
 </div>
}
