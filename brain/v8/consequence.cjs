'use strict';
// Partition deterministic states by observable completion and enabled actions.
// Equivalent branches have the same accepted future action sequences under
// the supplied vocabulary. This says nothing about visual appeal or fun.
function consequences(states, goals, edges) {
  const paths = new Map(states.map(s=>[s,new Map()]));
  for (const [s,a,t] of edges) paths.get(s).set(a,t);
  const terminal = new Set(goals);
  const ordered = s=>[...paths.get(s).keys()].sort();
  let groups = new Map(states.map(s=>[s,Number(terminal.has(s))]));
  for (let i=0;i<states.length;i++) {
    const codes = new Map(), refined = new Map();
    for (const s of states) {
      const code=JSON.stringify([groups.get(s),ordered(s).map(a=>[a,groups.get(paths.get(s).get(a))])]);
      if (!codes.has(code)) codes.set(code,codes.size);
      refined.set(s,codes.get(code));
    }
    const stable=codes.size===new Set(groups.values()).size;
    groups=refined;
    if (stable) break;
  }
  const choices=[];
  for (const state of states) {
    if (paths.get(state).size<2) continue;
    const clusters=new Map();
    for (const [action,to] of paths.get(state)) {
      const group=groups.get(to);
      if (!clusters.has(group)) clusters.set(group,[]);
      clusters.get(group).push({action,to,next:ordered(to),complete:terminal.has(to)});
    }
    choices.push({state,distinctFutures:clusters.size,groups:[...clusters.values()]});
  }
  return {choices,indistinguishable:choices.filter(c=>c.distinctFutures===1).map(c=>c.state),
    limitation:'Action names and terminal status only. Hidden effects and different names for identical actions need a human review.'};
}
module.exports={consequences};
