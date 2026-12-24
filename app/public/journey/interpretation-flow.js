// The durable result → interpretation transition consumes the automatic attempt.
// Refreshing an unfinished interpretation waits for an explicit retry. Failed attempts wait
// for an explicit retry; successful readings are retrieved from server storage.
export function createInterpretationFlow(journey){
  const attempts=new Set();
  let pending=false,error='',lastKey=null;
  const key=state=>`${state.game.gameJourney.journeyPersonaId}:${state.workflow.workflowEventId}`;
  return {
    get pending(){return pending;},
    get error(){return journey.state&&lastKey===key(journey.state)?error:'';},
    needs(state){return state && state.workflow.workflowStage==='result' && !attempts.has(key(state)) && !pending;},
    async request(){
      if(pending)return journey.state;
      lastKey=key(journey.state);attempts.add(lastKey);pending=true;error='';
      try{
        if(journey.state.workflow.workflowStage==='result')await journey.command('interpretation');
        if(journey.state.aiConsent!==false&&!journey.state.interpretation)await journey.interpret();
        return journey.state;
      }catch(cause){error=cause.message;throw cause;}
      finally{pending=false;}
    }
  };
}
