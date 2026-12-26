import * as THREE from 'three';
import board from './juku-board.json';

const roles = {
  D1:'8080 processor', D2:'PROM .037', D6:'PROM .038', D8:'ROM select', D9:'I/O decoder',
  D41:'Video timing', D42:'Pixel serializer', D43:'Pixel serializer', D94:'PROM .092',
   D10:'Interrupt controller', D11:'Serial interface',
  D15:'ROM', D16:'ROM', D26:'Parallel interface', D27:'Parallel interface',
  D54:'Timer', D55:'Timer', D57:'Timer', D93:'Floppy controller',
};

// Board-local millimetres. Rotate each footprint about its KiCad origin,
// then batch the bodies, leads and pads into a few instanced draw calls.
export function makeBoard(invalidate) {
  const root = new THREE.Group(), assembly = new THREE.Group();
  root.position.set(-.155,.0106,-.14);
  root.scale.setScalar(.001);
  root.add(assembly);
  const {width,depth,thickness} = board;
  const box = new THREE.BoxGeometry(), round = new THREE.CylinderGeometry(.5,.5,1,12);
  const batches = new Map([[box,[]],[round,[]]]);
  const origin = new THREE.Object3D(), part = new THREE.Object3D();
  function add(shape,color,x,y,z,w,h,d,axial=false) {
    part.position.set(x,y,z);
    part.scale.set(w,h,d);
    part.rotation.z = axial ? Math.PI/2 : 0;
    part.updateMatrix();
    batches.get(shape).push({color,matrix:origin.matrix.clone().multiply(part.matrix)});
  }
  const metal=0xc4bda9, black=0x262326, blue=0x205d84;
  const targets = [], chips = new Map();
  const indicator = new THREE.BoxHelper(undefined,0xffcb57);
  indicator.material.depthTest=false;
  indicator.renderOrder=5;
  root.add(indicator);
  const select=document.getElementById('juku-chip');
  for(const p of board.parts) {
    const {x,z,angle,footprint:f,pads,ref,fitted}=p;
    origin.position.set(x,0,z);
    origin.rotation.y=angle*Math.PI/180;
    origin.updateMatrix();
    const dip=f.startsWith('DIP-');
    const [span,end]=pads.at(-1);
    for(const [u,v] of pads) {
      add(round,0xb59967,u,.08,v,1.55,.16,1.55);
      add(round,fitted?metal:black,u,.2,v,.8,.2,.8);
    }
    if(dip) {
      const length=pads[pads.length/2-1][1]+2.54;
      const mid=(length-2.54)/2, id=Number(ref.slice(1));
      const socket=[2,6,8,15,16].includes(id);
      const lift=socket?3:0;
      const target=new THREE.Mesh(box);
      target.position.set(span/2,fitted?2.5+lift:.5,mid).applyMatrix4(origin.matrix);
      target.rotation.y=origin.rotation.y;
      target.scale.set(span+2,fitted?6:1,length);
      target.userData.chip=ref;
      target.updateMatrixWorld();
      targets.push(target);
      chips.set(ref,{target,p,role:roles[ref] || (id>=60 && id<=91?'DRAM':id>=17 && id<=22?'ROM':'')});
      if(!fitted)continue;
      if(socket)add(box,blue,span/2,1.5,mid,span+2,3,length);
      for(const [u,v] of pads) {
        add(box,metal,u,lift+1.35,v,.5,2.7,.65);
        add(box,metal,u+(u?-.55:.55),lift+2.55,v,1.5,.4,.65);
      }
      add(box,id===1?0x393336:black,span/2,lift+2.7,mid,span-1.3,3.8,length-.5);
      add(round,0x897c65,2,lift+4.63,.65,1.1,.1,1.1);
      if(id===15||id===16)add(round,0x51637a,span/2,lift+4.7,mid,6,.25,6);
    } else if(fitted) {
      if(f.includes('Axial')||f.startsWith('D_DO')) {
        const cap=f.startsWith('CP'), d=cap?6.5:2.4;
        add(round,metal,span/2,d/2,0,.55,span,.55,true);
        add(round,cap?metal:f.startsWith('R')?0x914638:0x9c6632,span/2,d/2,0,d,span*.7,d,true);
      } else if(f.startsWith('C_Disc'))add(box,0xb79155,span/2,2.7,0,5,5,2.5);
      else if(f.startsWith('CP_Radial'))add(round,metal,span/2,4,0,5,8,5);
      else if(f.startsWith('PinHeader')) {
        add(box,black,0,1,end/2,2.5,2,end+2.5);
        for(const [u,v] of pads)add(box,metal,u,3,v,.65,6,.65);
      } else if(f.includes('CONN')) {
        const w=span-pads[0][0]+5;
        add(box,blue,(span+pads[0][0])/2,4,-5,w,8,8);
        for(const [u,v] of pads)add(box,metal,u,1,(v-1)/2,.55,2,v+5);
      } else if(f.startsWith('TO-'))add(box,black,2,3,0,5,6,3);
      else if(f.startsWith('SW_'))add(box,0x77533c,4,3,6,10,6,17);
      else if(f.startsWith('Crystal'))add(box,metal,2.45,3,7,10,6,13);
    }
  }
  for(const [shape,items] of batches) {
    const mesh=new THREE.InstancedMesh(shape,new THREE.MeshStandardMaterial({roughness:.7}),items.length);
    items.forEach(({matrix,color},i)=>{
      mesh.setMatrixAt(i,matrix);
      mesh.setColorAt(i,new THREE.Color(color));
    });
    assembly.add(mesh);
  }

  const slab=new THREE.Mesh(box,new THREE.MeshStandardMaterial({color:0x79502c}));
  slab.position.set(width/2,-thickness/2,depth/2);
  slab.scale.set(width,thickness,depth);
  root.add(slab);
  const face=new THREE.Mesh(new THREE.PlaneGeometry(width,depth),
    new THREE.MeshBasicMaterial({toneMapped:false}));
  face.rotation.x=-Math.PI/2;
  face.position.set(width/2,.01,depth/2);
  root.add(face);

  const mode=document.getElementById('juku-layer'), status=document.getElementById('juku-photo-status');
  const maps=new Map();
  function closeup() {
    const ref=select.value, tile=document.getElementById('juku-tile');
    tile.hidden=!ref;
    if(!ref)return;
    const filename=chips.get(ref).p[mode.value==='solder'?'solder':'component'];
    tile.textContent='Original close-up · '+ref+' ↗';
    tile.href='https://media.githubusercontent.com/media/ddanila/8080-cosim/c5f8f766183b29f5dbaecdebeee638d71b624d95/ref/photos/juku-pcb-2/'+filename;
  }
  function layer() {
    closeup();
    assembly.visible=mode.value==='model';
    const side=mode.value==='solder'?'solder':'component';
    const url=import.meta.env.BASE_URL+'models/juku/'+side+'_grid-rectified.jpg';
    document.getElementById('juku-photo').href=url;
    face.material.map=maps.get(side) || null;
    face.visible=!!face.material.map;
    face.material.needsUpdate=true;
    status.textContent=face.visible?'':'Loading photograph…';
    if(!face.visible)new THREE.TextureLoader().load(url,map=>{
      map.colorSpace=THREE.SRGBColorSpace;
      map.anisotropy=4;
      maps.set(side,map);
      if(side===(mode.value==='solder'?'solder':'component'))layer();
    },undefined,()=>{if(!face.visible)status.textContent='Photograph unavailable.';});
    invalidate();
  }
  mode.onchange=layer;
  layer();

  for(const ref of [...chips.keys()].sort((a,b)=>a.slice(1)-b.slice(1))) {
    const {p,role}=chips.get(ref);
    select.add(new Option([ref,role,p.fitted?p.value:'empty'].filter(Boolean).join(' · '),ref));
  }
  function mark(ref) {
    select.value=ref;
    closeup();
    indicator.visible=!!ref;
    if(ref)indicator.setFromObject(chips.get(ref).target);
    invalidate();
  }
  select.onchange=()=>mark(select.value);
  mark('D1');
  return {root,mark,pick(ray) {
    // Targets are detached, in the same board frame for both photographs.
    const local=new THREE.Raycaster();
    local.ray.copy(ray.ray).applyMatrix4(root.matrixWorld.clone().invert());
    return local.intersectObjects(targets,false)[0]?.object;
  }};
}
