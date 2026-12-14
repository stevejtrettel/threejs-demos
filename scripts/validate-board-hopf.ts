// Numerical references for the two studies. Run from the repository root with
// node --import ./scripts/reg-alias.mjs scripts/validate-board-hopf.ts
import assert from 'node:assert/strict'
import { Dop853, solve } from 'kit/math'
import { Matrix } from '../src/math/linear-algebra/Matrix.ts'
import type { Manifold } from '../src/math/manifolds/types.ts'
import { parallelTransportOperator } from '../src/math/manifolds/parallelTransportOperator.ts'
import { geodesicDeriv } from '../src/math/geodesics/geodesicFlow.ts'
import { FlatHopfTorus } from '../src/math/hopf/FlatHopfTorus.ts'

const bounds = () => ({ min: [-4,-4], max: [4,4] })
const tau = 2*Math.PI
const angle = (x:number) => Math.atan2(Math.sin(x),Math.cos(x))

// A flat board in skew, nonuniform coordinates. X(u,v)=(f(u)+bv,v,0).
// Neither a fixed coordinate step nor a fixed pair of components is
// geometrically constant along v=0. The physical answer is elementary.
function board() {
  const b=.6, f=(u:number)=>u+.5*u**3, d=(u:number)=>1+1.5*u*u
  const patch:Manifold = {
    dim:2, getDomainBounds:bounds,
    computeMetric:([u])=>Matrix.fromRows([[d(u)**2,b*d(u)],[b*d(u),1+b*b]]),
  }
  const n=16
  const arc=Array.from({length:n+1},(_,i)=>3*i/n)
  // du/ds = 1/|X_u|. Evaluate the guide at equal distances.
  const tol={rtol:1e-12,atol:1e-12}
  const seeds=solve(new Dop853({
    dimension:1, rhs(_s,y,out){out[0]=1/d(y[0])},
  },tol),[-1],{from:0,to:3,sampleAt:arc})
  assert.equal(seeds.status,'ok')
  const deriv=geodesicDeriv(patch)
  const stepper=new Dop853({
    dimension:4, rhs(_s,y,out){out.set(deriv(Array.from(y),_s))},
  },tol)
  let worst=0
  for(const [i,u] of seeds.values.entries()){
    // The ortho frame is world (x,y) here. Apply the transport at the
    // exact seed parameter, then convert the unit direction to components.
    const R=parallelTransportOperator({
      patch,curve:t=>[t,0],tangent:()=>[1,0],tMin:-1,tMax:u,steps:128,
    }).operators.at(-1)!
    const x=.6*R.get(0,0)+.8*R.get(0,1)
    const y=.6*R.get(1,0)+.8*R.get(1,1)
    const ray=solve(stepper,[u,0,(x-b*y)/d(u),y],{from:0,to:1.5,sampleAt:[0,.5,1,1.5]})
    assert.equal(ray.status,'ok')
    for(const [j,s] of ray.times.entries()){
      const a=ray.values[4*j], v=ray.values[4*j+1]
      worst=Math.max(worst,Math.hypot(f(a)+b*v-(-1.5+arc[i]+.6*s),v-.8*s))
    }
  }
  const gaps=arc.slice(1).map((_,i)=>f(2*(i+1)/n-1)-f(2*i/n-1))
  console.log('Plane: coordinate-spaced gap ratio',Math.max(...gaps)/Math.min(...gaps),
    'maximum error of transported rays',worst)
  assert.ok(worst<1e-6)
}

// A circle in the stereographic plane projects to a spherical circle.
// At center = 1/2 it goes through the north pole. Compare independent
// algorithms and the oriented cap area, including the branch cut.
function loop(center:number, radius:number, sign:number){
  const sphere:Manifold={
    dim:2, getDomainBounds:bounds,
    computeMetric:([x,y])=>{
      const g=4/(1+x*x+y*y)**2
      return Matrix.fromRows([[g,0],[0,g]])
    },
  }
  const uv=(t:number)=>[center+radius*Math.cos(t),sign*radius*Math.sin(t)]
  const R=parallelTransportOperator({
    patch:sphere,curve:uv,tangent:t=>[-radius*Math.sin(t),sign*radius*Math.cos(t)],
    tMin:0,tMax:tau,steps:512,
  }).operators.at(-1)!
  const turn=Math.atan2(R.get(1,0),R.get(0,0))
  // The cap in sphere coordinates satisfies
  // 2cx + (1-c²+r²)z >= 1+c²-r².
  const h=(1+center**2-radius**2)/Math.hypot(2*center,1-center**2+radius**2)
  const area=sign*tau*(1-h)
  assert.ok(Math.abs(angle(turn-area))<1e-6)
  let previous=Infinity
  for(const samples of [512,1024,2048]){
    const torus=new FlatHopfTorus({samples})
    torus.update((t,out)=>{
      const [u,v]=uv(t*tau), q=u*u+v*v
      return out.set(2*u,2*v,1-q).multiplyScalar(1/(1+q))
    })
    const err=Math.abs(angle(torus.holonomy-area/2))
    assert.ok(err<previous/3)
    previous=err
    if(samples===2048){
      const mismatch=Math.abs(angle(turn-2*torus.holonomy))
      console.log({center,radius,sign,turn,phase:torus.holonomy,mismatch})
      assert.ok(err<2e-6 && mismatch<4e-6)
    }
  }
}
board()
for(const sign of [1,-1]){
  loop(0,.5,sign)
  loop(.5,.5,sign)
  loop(0,1.5,sign)
}
