// A typed formula such as "a*s + sin(2s)". Names not listed are an error. No eval.
const F:Record<string,(x:number)=>number>={sin:Math.sin,cos:Math.cos,tan:Math.tan,exp:Math.exp,log:Math.log,sqrt:Math.sqrt,abs:Math.abs,sinh:Math.sinh,cosh:Math.cosh,tanh:Math.tanh,atan:Math.atan}, K:Record<string,number>={pi:Math.PI,e:Math.E}
type E=(v:readonly number[])=>number
export function expression(text:string,names:readonly string[]):(...v:number[])=>number {
  const t=text.match(/\d*\.?\d+(?:e[+-]?\d+)?|[a-z]+|[-+*/^()]|\S/gi)??[]; let i=0
  const eat=(c:string)=>t[i]===c&&!!++i, bad=(m:string):never=>{throw new RangeError(`${m} in “${text}”`)}
  function sum():E{ let a=product(); for(;;){ if(eat('+')){const x=a,y=product();a=v=>x(v)+y(v)} else if(eat('-')){const x=a,y=product();a=v=>x(v)-y(v)} else return a } }
  function product():E{ let a=signed(); for(;;){ if(eat('*')){const x=a,y=signed();a=v=>x(v)*y(v)} else if(eat('/')){const x=a,y=signed();a=v=>x(v)/y(v)} else if(t[i]&&/^[a-z(\d.]/i.test(t[i]!)){const x=a,y=power();a=v=>x(v)*y(v)} else return a } }
  function signed():E{ if(eat('-')){const x=signed();return v=>-x(v)} eat('+'); return power() }
  function power():E{ const x=atom(); if(eat('^')){const y=signed();return v=>x(v)**y(v)} return x }
  function atom():E{ const q=t[i++]; if(q===undefined) return bad('Something is missing'); if(q==='('){const x=sum();if(!eat(')'))bad('Missing )');return x} if(/^[\d.]/.test(q)){const n=Number(q);return ()=>n}
    const k=names.indexOf(q); if(k>=0) return v=>v[k]!; if(q in F){ if(!eat('('))bad(`Write ${q}(…)`); const x=sum();if(!eat(')'))bad('Missing )');return v=>F[q]!(x(v)) } if(q in K) return ()=>K[q]!; return bad(`Unknown “${q}”`) }
  const r=sum(); if(i<t.length) bad(`Unexpected “${t[i]}”`); return (...v)=>r(v) }
