// Where does each grid say the loop breaks? Exact: R1=sqrt(s+s^2/4), R0=sqrt(s).
import { surface } from 'kit/math'; import { insideBall, cut, sections, triangulate } from 'kit/geometry'
const s=1/Math.sqrt(.3)-1; console.log('exact loop→4 arcs',Math.sqrt(s+s*s/4).toFixed(6),' arcs→nothing',Math.sqrt(s).toFixed(6))
const I=[-1.25,1.25] as const,X=surface(I,I,(u,v)=>[u,v,u*v])
for(const n of [9,17,33,65,129]){const patch=triangulate(X,{samples:[n,n]}),K=patch.sampleField((u,v)=>-1/(1+u*u+v*v)**2)
  const seen:string[]=[];let prev=''
  for(let R=1.06;R>.88;R-=.0005){let d='';try{const pc=cut(patch.mesh,insideBall(R)),l=sections(pc.restrict(K),[-.3])[0]!.lines;d=l.length+(l.length&&l.every(q=>q.path.closed)?'loop':'')}catch(e){d='ERR '+(e as Error).message.slice(0,40)}
    if(d!==prev)seen.push(d+'@'+R.toFixed(4));prev=d}
  console.log(String(n).padStart(4),seen.join('  '))}
