// Centered RMS and Slaney mel filters follow extract.py (16 kHz mono).
function energy(x, size, hop) {
  const sums = new Float64Array(x.length+1)
  for(let i=0;i<x.length;i++) sums[i+1]=sums[i]+x[i]*x[i]
  return Array.from({length:1+Math.floor(x.length/hop)},(_,i)=>
    sums[Math.min(x.length,i*hop+size/2)]-sums[Math.max(0,i*hop-size/2)])
}

function spectrum(x, start) {
  const a=new Float64Array(1024), b=new Float64Array(1024)
  for(let i=0,j=0;i<1024;i++){
    a[j]=(x[start+i]||0)*(.5-.5*Math.cos(2*Math.PI*i/1024))
    let bit=512
    while(j&bit){j^=bit; bit>>=1}
    j|=bit
  }
  for(let h=1;h<1024;h*=2){
    for(let k=0;k<h;k++){
      const c=Math.cos(Math.PI*k/h), s=-Math.sin(Math.PI*k/h)
      for(let i=k;i<1024;i+=2*h){
        const j=i+h, re=c*a[j]-s*b[j], im=s*a[j]+c*b[j]
        a[j]=a[i]-re; b[j]=b[i]-im
        a[i]+=re; b[i]+=im
      }
    }
  }
  return a.slice(0,513).map((v,i)=>v*v+b[i]*b[i])
}

function estimate(samples){
  const trim=energy(samples,2048,512)
  const limit=Math.max(...trim)*10**-3.5
  const x=samples.subarray(trim.findIndex(v=>v>limit)*512,
    (trim.findLastIndex(v=>v>limit)+1)*512)
  const e=energy(x,1024,320), peak=Math.max(...e)
  const active=e.map(v=>v>peak*.001)
  if(peak<.001 || active.filter(Boolean).length<150)
    throw Error('声が小さいか短すぎます。3秒以上、はっきり話してください。')
  let max=-Infinity
  const frames=e.map((_,i)=>{
    const p=spectrum(x,i*320-512)
    return model.filters.map(([j,w])=>{
      const db=10*Math.log10(Math.max(1e-10,w.reduce((v,a,k)=>v+a*p[j+k],0)))
      max=Math.max(max,db)
      return db
    })
  }).filter((_,i)=>active[i])
  const mean=[], std=[]
  for(let k=0;k<20;k++){
    const basis=Array.from({length:128},(_,i)=>
      Math.cos(Math.PI*k*(i+.5)/128)/Math.sqrt(k?64:128))
    const values=frames.map(row=>row.reduce((v,d,i)=>v+Math.max(max-80,d)*basis[i],0))
    const m=values.reduce((a,b)=>a+b)/values.length
    mean.push(m)
    std.push(Math.sqrt(values.reduce((v,a)=>v+(a-m)**2,0)/values.length))
  }
  return mean.concat(std).reduce((v,a,i)=>v+a*model.weights[i],model.bias)
}
