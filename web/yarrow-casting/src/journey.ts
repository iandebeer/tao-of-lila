import type { EngineCastingState } from './types';

interface Host {
  svg: SVGSVGElement;
  engine: EngineCastingState;
  saved: unknown;
  advance: (previous: EngineCastingState) => Promise<EngineCastingState>;
  describe: (caption: string, status: string, action: string, complete: boolean) => void;
}
// A resumable projection of already committed engine facts. One request saves
// a complete line; this renderer never replays randomness or samples stalks.
export function mountJourneyCeremony(host: Host) {
  let engine=host.engine,disposed=false,busy=false;
  const draw=()=>{
    const latest=engine.completedLines[engine.completedLines.length-1],remaining=latest?.finalStalkCount??engine.workingStalks;
    const counted=engine.totalStalks-engine.setAside-remaining;
    const stalks=(count:number,x:number)=>Array.from({length:count},(_,i)=>`<path d="M ${x+(i%12)*13} ${145+Math.floor(i/12)*72} v 62"/>`).join('');
    host.svg.innerHTML=`<g fill="none" stroke="#96733e" stroke-width="5" stroke-linecap="round"><path d="M 440 65 h 320"/>${stalks(counted,180)}${stalks(remaining,740)}</g><g fill="#51412b" font-family="serif" font-size="28" text-anchor="middle"><text x="600" y="40">${engine.setAside} set aside</text><text x="245" y="470">${counted} counted / removed</text><text x="810" y="470">${remaining} remaining</text></g>`;
    const complete=Boolean(engine.result),count=engine.completedLines.length;
    host.describe(latest?`${latest.lineValue} · ${{6:'Old yin',7:'Young yang',8:'Young yin',9:'Old yang'}[latest.lineValue]}${latest.isChanging?' · Changing':''}`:'',`${count} of 6 lines cast`,complete?'See the Hexagram':`Cast line ${count+1}`,complete);
  };
  draw();
  return {
    dispose(){disposed=true;},
    async next(){
      if(busy||disposed||engine.result)return;
      busy=true;
      try{
        host.describe('Casting…',`${engine.completedLines.length} of 6 lines cast`,'Saving…',false);
        engine=await host.advance(engine);
        if(!disposed)draw();
        // Keep the newly revealed line visible through a double tap's second
        // click. The host disables activation until this promise settles.
        await new Promise(resolve=>setTimeout(resolve,500));
      }finally{busy=false;}
    }
  };
}
