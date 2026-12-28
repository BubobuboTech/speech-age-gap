const $=s=>document.querySelector(s)
const mic=$('#mic'), pick=$('#pick'), input=$('input'), statusText=$('#status')
const result=$('output'), canvas=$('canvas'), ctx=canvas.getContext('2d')
let recorder, stream, context, tick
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
  mic.disabled=pick.disabled=true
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
  mic.disabled=pick.disabled=false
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
    result.textContent=age>=18&&age<=86?'推定 '+Math.round(age)+' 歳':'学習範囲外'
    $('#timer').textContent=(n/16000).toFixed(1)+' 秒を解析'
    statusText.textContent='声の特徴からの推定です。もう一度録音して比べられます。'
    mic.disabled=pick.disabled=false
  }catch(e){fail(e instanceof Error && e.name==='Error'?e.message:'音声を読み込めません。WAVなど別の形式でお試しください。')}
}
pick.onclick=()=>input.click()
input.onchange=()=>{
  const file=input.files[0]
  input.value=''
  if(file) analyze(file)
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
  }catch{fail('マイクの使用を許可するか、音声ファイルを選んでください。録音にはHTTPSまたはlocalhostが必要です。')}
}
window.addEventListener('pagehide',()=>{if(recorder)fail('録音を中止しました。')})
