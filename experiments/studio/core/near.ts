/** Index of the closest point within reach, or null. For saying what a press took hold of. */
export function closest(points:readonly (readonly number[])[],at:readonly number[],reach:number):number|null { let best:number|null=null,d0=reach; points.forEach((p,i)=>{const d=Math.hypot(...p.map((x,k)=>x-(at[k]??0)));if(d<d0){d0=d;best=i}}); return best }

/** The last tenth of a second of a gesture, up to the moment of release. Pausing before letting go gives no speed. */
export function recent<S>(track:readonly {time:number,state:S}[],release:number){ const last=track.at(-1); if(!last) return track; const near=track.filter(t=>release-t.time<=.1); return near.length?(release>last.time+.03?[...near,{time:release,state:last.state}]:near):[{time:release-.1,state:last.state},{time:release,state:last.state}] }
