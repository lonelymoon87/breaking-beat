// Only panel identifiers and start times live in memory. Do not persist event payloads.
export function observeAgents(orca,notify){
 const busy=new Map(),panes=new Map(),seen=new Set()
 let seeding=true
 function update({paneKey,terminalId,state,receivedAt,mainAgent,stateStartedAt}){
  const prior=panes.get(paneKey)
  const id=terminalId||prior||paneKey
  if(!id||!['working','done','waiting','blocked'].includes(state))return
  if(seeding)seen.add(id)
  if(paneKey&&terminalId){
   if(state==='working')panes.set(paneKey,id)
   if(busy.has(paneKey)){busy.set(id,busy.get(paneKey));busy.delete(paneKey)}
  }
  if(state==='working'){
   const start=mainAgent?.state==='working'?mainAgent.stateStartedAt:stateStartedAt
   if(!busy.has(id))busy.set(id,start||receivedAt||Date.now())
  }else{
   if(paneKey)panes.delete(paneKey)
   if(!busy.delete(id))return
  }
  notify(busy.size,Math.min(...busy.values()))
 }
 try{orca.on('agent.status.changed',update)}catch{return}
 // A late initial snapshot must never resurrect a pane already marked done.
 ;(async()=>{
  try{
   const {agents}=await orca.host.call('agents.list',{})
   for(const a of agents)if(a.terminalId&&a.state==='working'&&!seen.has(a.terminalId))update(a)
  }catch{}finally{seeding=false;seen.clear()}
 })()
}
