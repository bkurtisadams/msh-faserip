// Run with Node 22+ from the system root. Stub the Foundry document surface
// so we can run the production save actions and ongoing engines without a world.
globalThis.PIXI={Graphics:class{}}
globalThis.game={user:{isGM:true,id:'gm'},users:{activeGM:{id:'gm'}},settings:{get:()=>false},modules:new Map(),time:{worldTime:120},msh:{},system:{id:"msh-faserip"}}
globalThis.Hooks={on(){},once(){},callAll(){}}
globalThis.foundry={applications:{apps:{FilePicker:class{}},api:{DialogV2:class{},ApplicationV2:class{},HandlebarsApplicationMixin:c=>c}},audio:{AudioHelper:{}},utils:{mergeObject:Object.assign}}
globalThis.window=globalThis
globalThis.ui={notifications:{warn:console.warn,info(){}}}
const {CheckAction}=await import('../scripts/modules/actions/check-action.js')
const {processDyingRound,applyDyingOngoing}=await import('../scripts/modules/effects/ongoing-engine.js')
import assert from "node:assert/strict"
globalThis.ChatMessage={create:async()=>{},getSpeaker:()=>({})}
globalThis.canvas={tokens:{placeables:[]}}
globalThis.foundry.utils.deepClone=structuredClone
const scope="msh-faserip"
function makeActor(){
  return {name:"Defender",id:"a",uuid:"Actor.a",documentName:"Actor",isOwner:true,
    system:{abilities:{endurance:{rank:"Excellent",value:20}},attributes:{health:{value:55,max:55}},details:{}},
    items:[],flags:{},effects:[],getFlag(s,k){return this.flags[s]?.[k] ?? this.flags[k]},setFlag(s,k,v){this.flags[k]=v},
    update(patch){for(const [path,v] of Object.entries(patch)){
      const keys=path.split("."),k=keys.pop()
      keys.reduce((o,key)=>o[key]??={},this)[k]=v
    }},
    createEmbeddedDocuments(type,docs){return docs.map(data=>{
      const e={...data,id:String(this.effects.length),statuses:new Set(data.statuses),
        getFlag(s,k){return this.flags[s]?.[k]},setFlag(s,k,v){this.flags[s][k]=v},update(p){Object.assign(this,p)}}
      this.effects.push(e);return e
    })}
  }
}
// Automatic Kill chip must register the real Dying effect, not just print its label.
const actor=makeActor()
globalThis.fromUuid=async()=>actor
const check=new CheckAction({actor,actionType:"kill",abilityName:"endurance",opts:{autoApply:true,skipChatMessage:true,preRolledResult:{colorLower:"green"},prefill:{targetUuid:actor.uuid,attackForm:"shooting",dmgThrough:1}}})
check.opts.prefill.dmgThrough = 0
await check.execute()
assert.equal(actor.effects.length, 0)
check.opts.prefill.dmgThrough = 1
await check.execute()
assert.equal(actor.system.abilities.endurance.rank,"Good")
assert.equal(actor.effects.filter(e=>e.getFlag(scope,"isDying")).length,1)
await processDyingRound(actor,{effectiveWorldTime:126})
assert.equal(actor.system.abilities.endurance.rank,"Typical")
const {getGrandSlamDistance}=await import("../scripts/modules/combat/damage-resolution.js")
const {GRAND_SLAM_AREAS}=await import("../scripts/rules/rules-reference.js")
const {resolveKillFeat,getKillContextFromAttackForm:context,isLethalAttackForm}=await import("../scripts/rules/kill-resolver.js")
const {criticalTime}=await import("../scripts/modules/recovery-timing.js")
const {processPoisonRound}=await import("../scripts/modules/effects/poison-engine.js")
const {committedClock,suppressCoreDelta,tickCriticalActors}=await import("../scripts/modules/combat/round-clock.js")
const {DeathSaveAction}=await import("../scripts/modules/actions/death-save-action.js")
// Printed movement table, both standard values and rank boundaries.
const slam = new CheckAction({actor, actionType:"slam", abilityName:"endurance",
  opts:{autoApply:true,returnResultOnly:true,preRolledResult:{colorLower:"white"},
    prefill:{targetUuid:actor.uuid,dmgThrough:1,attackerStrength:0}}})
assert.equal((await slam.execute()).knockbackDistance,0)
slam.opts.prefill.attackerStrength=100
assert.equal((await slam.execute()).knockbackDistance,10)
const expected=[1,2,3,4,5,6,7,8,9,10,12,14,16,32,50,100]
for(const values of [[2,4,6,10,20,30,40,50,75,100,150,200,500,1000,3000,5000],
  [1,3,5,8,16,26,36,46,63,88,126,176,351,1000,3000,5000]])
  assert.deepEqual(values.map(getGrandSlamDistance),expected)
assert.equal(getGrandSlamDistance(0),0)
assert.equal(getGrandSlamDistance(Infinity),100)
assert.equal(GRAND_SLAM_AREAS["Shift-X"],GRAND_SLAM_AREAS["Shift X"])
for(const form of ["edged","shooting","throwing-edged","energy","blunt"]){
  for(const color of ["white","green","yellow","red"]){
    const lethal=color==="white" || (color==="green" && ["edged","shooting"].includes(form))
    assert.equal(resolveKillFeat(color,context(form)).outcome,lethal?"EnduranceLoss":"NoEffect")
  }
}
assert.equal(isLethalAttackForm("throwing-edged"),true)
const other=makeActor()
await Promise.all([applyDyingOngoing(other),applyDyingOngoing(other)])
assert.equal(other.effects.filter(e=>e.getFlag(scope,"isDying")).length,1)
assert.equal(other.system.abilities.endurance.rank,"Good")
assert.equal(await processDyingRound(other,{effectiveWorldTime:126}),"stepped")
assert.equal(other.getFlag(scope,"endRankLoss").at,126)
assert.equal(criticalTime(null,120,6),126)
assert.equal(criticalTime(0,120),0)
// A poison FEAT due at 110 must run at 120. The concurrent Dying step waits.
const poisoned=makeActor()
poisoned.createEmbeddedDocuments("ActiveEffect",[{flags:{[scope]:{ongoingId:"poison",nextFeatAt:110,intensityRank:"Excellent"}}}])
game.msh.rollUniversalTable=()=>"white"
globalThis.Roll=class {async evaluate(){return {total:1}}}
assert.equal(await processPoisonRound(poisoned,{effectiveWorldTime:0}),"waiting")
assert.equal(await processPoisonRound(poisoned),"stepped")
assert.equal(poisoned.getFlag(scope,"endRankLoss").at,120)
await applyDyingOngoing(poisoned)
assert.equal(await processDyingRound(poisoned),"none")
assert.equal(poisoned.system.abilities.endurance.rank,"Good")
await processDyingRound(poisoned,{effectiveWorldTime:126})
assert.equal(poisoned.system.abilities.endurance.rank,"Typical")

for(const form of ["throwing-edged","shooting"]){
  const victim=makeActor()
  game.msh.rollUniversalTable=()=>"green"
  const save=new DeathSaveAction({actor:victim,opts:{fromZeroHealth:false,attackForm:form,blindside:true,autoApply:true}})
  await save.execute()
  assert.equal(victim.system.abilities.endurance.rank,form==="shooting"?"Good":"Excellent")
}
const order=[]
const clone={...poisoned,uuid:"Scene.s.Token.b.Actor.a"}
await tickCriticalActors([poisoned,poisoned,clone],126,a=>order.push("P"+a.uuid),a=>order.push("D"+a.uuid))
assert.deepEqual(order,["P"+poisoned.uuid,"D"+poisoned.uuid,"P"+clone.uuid,"D"+clone.uuid])
// Only committed forward rounds advance the clock, including with two GMs.
const config={combatSyncEnabled:true,"ctt.syncMode":"off",useRawTurnPhases:true}
game.settings.get=(s,k)=>config[k]
game.time.advance=async delta=>game.time.worldTime+=delta
const combat={previous:{round:1},combatants:[],round:2,flags:{},getFlag(s,k){return this.flags[k]},async setFlag(s,k,v){this.flags[k]=v}}
const ticks=[],calls=[]
const run=(changed,opts={})=>committedClock(combat,changed,opts,n=>{calls.push(n);return true},(_,now)=>ticks.push(now))
const options={worldTime:{delta:6}}
suppressCoreDelta(combat,{round:2},options)
assert.equal(options.worldTime.delta,0)
assert.equal(game.time.worldTime,120)
await run({round:1})
await run({turn:1})
await Promise.all([run({round:2}),run({round:2})])
await run({round:1},{direction:-1})
await run({round:2})
assert.deepEqual(ticks,[126])
game.users.activeGM.id="other"
await run({round:3})
assert.equal(game.time.worldTime,126)
game.users.activeGM.id="gm"
game.modules.set("calendar-time-tracker",{active:true})
config["ctt.syncMode"]="turn"
await run({turn:2})
await run({round:3,turn:0})
assert.deepEqual(ticks,[126,132])
assert.deepEqual(calls,[1])
config.useRawTurnPhases=false
await run({turn:1},{mshNoTimeAdvance:true})
await run({turn:2})
assert.deepEqual(calls,[1,1])
assert.equal(game.time.worldTime,126)
// The GM bridge carries only the requested damage context. An unrelated write
// during the same turn is independent.
const { runAsGM } = await import("../scripts/gm-utils.js");
const writes = [];
globalThis.fromUuid = async () => ({ update: (data, options) => writes.push(options) });
for (const context of [{mshCombatDamage:true}, {mshDyingTick:true}, {}]) {
  await runAsGM({operation:"update", targetActorUuid:"Actor.a",
    args:[{"system.attributes.health.value":0}], ...context});
}
assert.deepEqual(writes, [{mshCombatDamage:true}, {mshDyingTick:true}, {}]);
const { buildActionsBox } = await import("../scripts/modules/actions/action-utils.js");
const box = buildActionsBox({showKill:true, damage:3, attackForm:"throwing-edged",
  prefillData:{blindside:true}, actorUuid:"Actor.a"});
assert.match(box,/data-blindside="true"/);
assert.match(box,/data-attack-form="throwing-edged"/);
console.log("Combat timing, poison, Endurance, Grand Slam and Kill regressions passed.")
