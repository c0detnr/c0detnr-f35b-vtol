'use strict';
// node tests/airframe_golden.cjs [REF]: poses of every moving exterior part, from the original game, into tests/golden/airframe.json
const fs=require('node:fs'),path=require('node:path'),out=path.join(__dirname,'golden/airframe.json');
const {vm}=require(path.resolve(process.argv[2]||process.env.REF||path.join(__dirname,'../..'),'tests/harness.cjs'));
const rows=vm.runInThisContext(`(()=>{
 const base={x:120.25,y:60,z:-340.5,compression:0,gear:1,vector:0,flaps:0,spoiler:0,door:0,fan:0,canopy:0,yawInput:0,rollInput:0,pitchInput:0,wheelSpeed:0,rpm:.8,thrust:.4,power:.4,
  cam:true,live:true,nav:true,strobe:true,landing:true,engine:true,floor:0,time:10.6,heading:0,ground:false,v:0,load:1,alpha:0,sonicAt:-9,crash:null,q:[0,0,0],open:0,cover:0};
 const cases={
  park:{canopy:1,ground:true,x:0,y:17,z:84,floor:17,compression:.043,rpm:0,thrust:0,live:false,nav:false},
  gear_up:{gear:0},gear_13:{gear:.13},gear_26:{gear:.26,yawInput:.5},gear_60:{gear:.6,yawInput:-.8,compression:.02},
  gear_down:{wheelSpeed:41,ground:true,compression:.11,yawInput:1,floor:60,q:[.02,.6,-.01],heading:-.6},
  hover:{vector:1,door:1,fan:.95,flaps:.5,q:[.05,-2.1,.04],heading:2.1,time:10.2},transition:{vector:.5,door:.45,fan:.4,flaps:1,gear:.4},
  flaps:{flaps:1,rollInput:.7,pitchInput:-.6,gear:0},rudders:{yawInput:-1,rollInput:-1,pitchInput:1,spoiler:1,gear:0,q:[.7,1.2,-2.4]},
  canopy:{canopy:.37},bay_half:{open:.5,gear:0},bay_open:{open:1,cover:.6,gear:0,q:[0,.4,.9]},gun:{cover:1,gear:0},
  cabin:{cam:false,gear:1,vector:.3,yawInput:.2,flaps:.3}
 };
 const tubes=aircraft.children.filter(o=>o.children.length===2&&o.children[1].material===chrome);
 const named={...airParts,HatchStrut0:tubes[0],HatchStrut1:tubes[1],HatchStrut0_rod:tubes[0].children[1],HatchStrut1_rod:tubes[1].children[1],landingLamp,
  flash0:flashes[0],flash1:flashes[1],navLight0:navLights[0],navLight1:navLights[1],vapourCone:vapour.cone,'stores/shutter':stores.model.shutter,'stores/carriage':stores.model.carriage,'stores/door0':stores.model.doors[0],'stores/door1':stores.model.doors[1],'stores':stores.model.root};
 undercarriage.forEach((g,i)=>named['gear'+i]=g.o);
 const shown=o=>{for(;o&&o!==scene;o=o.parent)if(!o.visible)return false;return true};
 const planes={shadow,shine};
 return Object.entries(cases).map(([id,change])=>{
  const state={...base,...change};
  Object.assign(s,state);s.orientation.setFromEuler(new T.Euler(...state.q,'YXZ'));s.health.flap=id==='flaps'?.4:0;
  for(const g of undercarriage)g.wheel.rotation.x=0;fan.rotation.y=0;
  updateAirframe(s,.05);stores.model.begin(state.open,state.cover);aircraft.updateMatrixWorld(true);
  const parts={},seen={};
  for(const [name,o] of Object.entries(named)){parts[name]=o.matrixWorld.elements.filter((_,i)=>i%4<3);seen[name]=shown(o)}
  for(const [name,o] of Object.entries(planes)){seen[name]=o.visible;if(o.visible){o.updateMatrixWorld(true);parts[name]=o.matrixWorld.elements.filter((_,i)=>i%4<3)}}
  const boxes={};
  if(id.startsWith('gear'))for(const k of ['0L','0R','1L','1R','2L','2R']){const b=new T.Box3().setFromObject(airParts['Door'+k],true);boxes['Door'+k]=[...b.min,...b.max]}
  return {id,state,flap:s.health.flap,parts,seen,boxes,glow:glow.opacity,shadowOpacity:shadow.material.opacity}
 })
})()`);
fs.writeFileSync(out,JSON.stringify(rows,(_,v)=>typeof v==='number'?+v.toFixed(7):v)+'\n');
console.log(rows.length,'states',Object.keys(rows[0].parts).length,'parts');
process.exit();
