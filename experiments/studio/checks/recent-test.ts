import { recent } from '../core/near.ts'
const t=Array.from({length:20},(_,i)=>({time:i*.01,state:i*.1})), v=(r:any)=>r.length<2?0:(r.at(-1).state-r[0].state)/(r.at(-1).time-r[0].time)
console.log('let go at once',v(recent(t,.195)).toFixed(2),'(hand moved at 10) | after 0.05 s',v(recent(t,.24)).toFixed(2),'| after a pause',v(recent(t,.8)).toFixed(2))
