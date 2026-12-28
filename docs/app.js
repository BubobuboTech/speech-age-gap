const $=s=>document.querySelector(s)
const mic=$('#mic'), pick=$('#pick'), input=$('input[type=file]'), statusText=$('#status')
const result=$('#result'), canvas=$('canvas'), ctx=canvas.getContext('2d')
const choices=$('fieldset'), clear=$('#clear'), names={ja:'日本語',en:'英語'}
let recorder, stream, context, tick, ages={}
const language=()=>$('input[name=language]:checked').id
const inRange=age=>age>=18&&age<=86
const show=(age,prefix='')=>inRange(age)?prefix+Math.round(age)+' 歳':'学習範囲外'
function compare(){
  for(const id in names) $('#age-'+id).textContent=id in ages?show(ages[id]):'未録音'
  const both='ja' in ages&&'en' in ages
  const gap=Math.round(ages.en)-Math.round(ages.ja)
  $('#gap').textContent=!both?'—':!inRange(ages.ja)||!inRange(ages.en)?'比較できません':
    (gap>0?'+':gap<0?'−':'±')+Math.abs(gap)+' 歳'
  clear.disabled=!Object.keys(ages).length
}
function idle(){
  const id=language()
  result.textContent=id in ages?show(ages[id],'推定 '):'録音待ち'
  $('#timer').textContent='00:00 / 00:30'
  statusText.textContent=names[id]+'の文を読んでください。最長30秒。音声は端末内で処理し、保存・送信しません。'
}
function lock(on){
  mic.disabled=pick.disabled=choices.disabled=on
  clear.disabled=on||!Object.keys(ages).length
}
function draw(data){
  ctx.clearRect(0,0,1200,220)
  for(let i=0;i<150;i++){
    const h=data?Math.min(210,5+Math.abs(data[i*3])*580):
      6+130*Math.sin(i*.31)**2*Math.sin(i*.078)**2*Math.sin(i*Math.PI/150)
    ctx.fillStyle=i%37<18?'#bafa96':'#65dac4'
    ctx.fillRect(i*8,110-h/2,5,h)
  }
}
draw()
function busy(label){
  lock(true)
  result.textContent=label
  $('#timer').textContent='00:00 / 00:30'
}
function release(){
  clearInterval(tick)
  stream?.getTracks().forEach(t=>t.stop())
  context?.close()
  context=stream=recorder=null
  mic.textContent='●　録音する'
  draw()
}
function fail(message){
  release()
  result.textContent='再試行してください'
  statusText.textContent=message
  lock(false)
}
async function analyze(file){
  busy('解析中…')
  statusText.textContent='端末内で処理しています。'
  try{
    if(file.size>20*1024*1024) throw Error('20 MB以下のファイルを選んでください。')
    const off=new OfflineAudioContext(1,480000,16000)
    const audio=await off.decodeAudioData(await file.arrayBuffer())
    const n=Math.min(audio.length,480000)
    const x=new Float32Array(n)
    for(let c=0;c<audio.numberOfChannels;c++){
      const y=audio.getChannelData(c)
      for(let i=0;i<n;i++) x[i]+=y[i]/audio.numberOfChannels
    }
    const age=estimate(x)
    const id=language(), other=id==='ja'?'en':'ja'
    ages[id]=age
    result.textContent=show(age,'推定 ')
    compare()
    $('#timer').textContent=(n/16000).toFixed(1)+' 秒を解析'
    statusText.textContent=other in ages?'日本語と英語の結果がそろいました。下の欄で比べられます。':
      names[id]+'の結果を記録しました。次は'+names[other]+'に切り替えて読んでみましょう。'
    lock(false)
  }catch(e){fail(e instanceof Error && e.name==='Error'?e.message:'音声を読み込めません。WAVなど別の形式でお試しください。')}
}
choices.onchange=idle
clear.onclick=()=>{ages={}; compare(); idle()}
pick.onclick=()=>input.click()
input.onchange=()=>{
  const file=input.files[0]
  input.value=''
  if(file) analyze(file)
}
function micError(e){
  const file='音声ファイルを選んで試すこともできます。'
  if(!navigator.mediaDevices?.getUserMedia||!window.MediaRecorder)
    return 'この画面では録音できません。SafariやChromeでページを開き直してください。'+file
  switch(e.name){
    case 'NotFoundError': return 'マイクが見つかりません。マイクをつなぐか、スマートフォンで開いてください。'+file
    case 'NotAllowedError': return 'マイクの使用が許可されていません。ブラウザや端末の設定で許可してください。アプリ内の画面では、SafariやChromeで開き直してください。'+file
    case 'NotReadableError':
    case 'AbortError': return 'マイクを使えません。通話や会議など、マイクを使うほかのアプリを閉じてからお試しください。'+file
    default: return '録音を始められませんでした。ページを再読み込みしてお試しください。'+file
  }
}
mic.onclick=async()=>{
  if(recorder){mic.disabled=true; recorder.stop(); return}
  busy('マイクを準備中')
  try{
    stream=await navigator.mediaDevices.getUserMedia({audio:{noiseSuppression:false,echoCancellation:false,autoGainControl:false}})
    context=new AudioContext()
    const analyzer=context.createAnalyser()
    context.createMediaStreamSource(stream).connect(analyzer)
    const buffer=new Float32Array(512)
    recorder=new MediaRecorder(stream)
    const chunks=[]
    recorder.ondataavailable=e=>chunks.push(e.data)
    recorder.onerror=()=>fail('録音できませんでした。')
    recorder.onstop=()=>{
      if(!recorder)return
      const file=new Blob(chunks,{type:recorder.mimeType})
      release()
      analyze(file)
    }
    recorder.start()
    mic.disabled=false
    mic.textContent='■　停止して推定'
    result.textContent='録音中'
    statusText.textContent='読み終えたら停止してください。30秒で自動停止します。'
    const start=performance.now()
    tick=setInterval(()=>{
      analyzer.getFloatTimeDomainData(buffer)
      draw(buffer)
      const seconds=Math.floor((performance.now()-start)/1000)
      $('#timer').textContent='00:'+String(seconds).padStart(2,'0')+' / 00:30'
      if(seconds>=30&&recorder.state==='recording') recorder.stop()
    },70)
  }catch(e){fail(micError(e))}
}
window.addEventListener('pagehide',()=>{if(recorder)fail('録音を中止しました。')})
// Browsers may restore the radio choice on reload.
idle()
