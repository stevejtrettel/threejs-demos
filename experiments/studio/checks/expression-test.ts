import { expression as x } from '../core/expression.ts'
const near=(a:number,b:number)=>Math.abs(a-b)<1e-12
const ok=[near(x('a*s + sin(2s)',['s','a'])(.7,3),2.1+Math.sin(1.4)),near(x('-s^2',['s'])(3),-9),near(x('2^3^2',[])(),512),near(x('1/2s',['s'])(4),2),near(x('2pi',[])(),2*Math.PI),near(x('(s+1)(s-1)',['s'])(3),8)]
const errs=['s+','sin s','q*2','(s','2 $ 3','alert(1)'].map(t=>{try{x(t,['s']);return 'ACCEPTED '+t}catch(e){return (e as Error).message}})
console.log(ok,errs)
