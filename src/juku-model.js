import * as THREE from 'three';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';

// Letter pairs follow the photographed Latin / Cyrillic keyboard.
const second = new Map([... 'QWERTYUIOPÜÕASDFGHJKLÖÄZXCVBNM'].map((c,i) =>
  [c, 'ЯВЕРТЫУИОПЧЩАСДФГХЙКЛЭШЗЬЦЖБНМ'[i]]));
const symbols = {
  '1':'!', '2':'"', '3':'#', '4':'$', '5':'%', '6':'&', '7':"'", '8':'(', '9':')', '0':'−',
  ',':'<', '.':'>', '/':'?', '-':'=', 'Ю @':'@', '\\ ^':'^', '[ {':'{', '] }':'}', ': *':'*', '; +':'+',
};

function legend(mesh, label, units) {
  if (label === 'Space') return;
  const badge = label === 'badge';
  const canvas = document.createElement('canvas');
  canvas.width = badge ? 768 : 128 * units;
  canvas.height = 128;
  const ctx = canvas.getContext('2d');
  ctx.textBaseline = 'middle';
  ctx.textAlign = 'center';
  ctx.fillStyle = '#fff8e6';
  if (badge) {
    ctx.font = 'bold 88px sans-serif';
    ctx.fillText('JUKU', 178, 67);
    ctx.font = 'bold 50px sans-serif';
    ctx.fillText('E5101', 536, 76);
  } else {
    const key = label.toUpperCase();
    const other = second.get(key) || (symbols[label] && label[0]);
    if (other) {
      ctx.font = 'bold 58px sans-serif';
      ctx.fillText(symbols[label] || key, 34, 36);
      ctx.fillStyle = '#fcaf70';
      ctx.fillText(other, 92, 94);
    } else {
      const lines = key === 'CAPS' ? ['CAPS','LOCK'] : key === 'LAT/RUS' ? ['LAT','RUS'] :
        [key === 'DELETE' ? 'DEL' : key];
      ctx.font = 'bold 48px sans-serif';
      lines.forEach((s,i)=>ctx.fillText(s,64*units,lines.length===1 ? 64 : 39+50*i,118*units));
    }
  }
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 4;
  const decal = new THREE.Mesh(new THREE.PlaneGeometry(badge ? 76 : 18*units-7, badge ? 13 : 11),
    new THREE.MeshBasicMaterial({map, transparent:true, depthWrite:false, toneMapped:false}));
  decal.position.z = badge ? .55 : 9.95;
  decal.raycast = () => {};
  mesh.add(decal);
}

export async function loadJuku(invalidate) {
  const url = new URL(import.meta.env.BASE_URL+'models/juku/juku.glb', location.origin);
  const {scene:group} = await new GLTFLoader().loadAsync(url.href);
  group.scale.setScalar(5);
  const keys = [], lamp = group.getObjectByName('lamp');
  group.traverse(mesh=>{
    if (!mesh.isMesh || mesh.material.isMeshBasicMaterial) return;
    mesh.castShadow = mesh.receiveShadow = true;
    if (mesh.name === 'badge') legend(mesh,'badge');
    const {contact, legend:label, units} = mesh.userData;
    if (contact === undefined) return;
    legend(mesh,label,units);
    keys.push({mesh,contact,y:mesh.position.y});
  });
  const cover = [group.getObjectByName('lid'),group.getObjectByName('keyboard_well'),
    group.getObjectByName('badge'),lamp,...keys.map(k=>k.mesh)];
  const exterior = [...group.children];
  let board, loading, open=false;
  function showBoard(value) {
    open=value;
    if(open && !board && !loading) {
      loading=true;
      import('./juku-board.js').then(({makeBoard})=>{
        board=makeBoard(invalidate);
        group.add(board.root);
        showBoard(open);
      }).catch(error=>{
        loading=false;
        document.getElementById('juku-photo-status').textContent='Board unavailable.';
        console.warn(error);
      });
    }
    for(const mesh of cover)mesh.visible=!(open && board);
    if(board)board.root.visible=open;
    invalidate();
  }
  return {
    group, showBoard,
    pick:ray=>open ? board?.pick(ray) : ray.intersectObjects(exterior,true)[0]?.object,
    mark:ref=>board?.mark(ref),
    power(on) { lamp.material.emissive.setHex(on ? 0xf34012 : 0); invalidate(); },
    keys(held) {
      for (const key of keys) {
        if (held.has(key.contact)) {
          clearTimeout(key.release);
          key.mesh.position.y = key.y - .003;
          key.pressed = performance.now();
        } else if (key.pressed !== undefined) {
          // Keep quick taps visible without stretching the guest contact.
          const remaining = Math.max(0, 85 - (performance.now() - key.pressed));
          key.release = setTimeout(() => { key.mesh.position.y = key.y; invalidate(); }, remaining);
          key.pressed = undefined;
        }
      }
      invalidate();
    }
  };
}
