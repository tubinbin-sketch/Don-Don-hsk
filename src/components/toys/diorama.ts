import {
  CatmullRomCurve3, CylinderGeometry, Group, Mesh, MeshStandardMaterial, SphereGeometry,
  TubeGeometry, Vector3, BufferGeometry, Float32BufferAttribute, type Object3D,
} from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { batchClay } from './batchClay';
import type { SceneWord } from './sceneWords';

// A few extra sculpted details, built inside the lazy 3D chunk. Units are in the
// same local space as the shipped GLBs. No textures or external model requests.
type Point = [number, number, number];
const amber = 0xffb23c, honey = 0xf58824, cream = 0xfff3cf, jade = 0x158a82, red = 0xe74435, ink = 0x57343a;
function piece(parent: Object3D, geo: BufferGeometry, color: number, pos: Point) {
  const mesh = new Mesh(geo, new MeshStandardMaterial({ color, roughness: .64 }));
  mesh.position.set(...pos);
  parent.add(mesh);
  return mesh;
}
// Source shapes are only read while baking a batch. Keep the small accents cheap.
const bead = new SphereGeometry(1, 8, 5);
const button = new SphereGeometry(1, 12, 7);
const disc = new SphereGeometry(1, 16, 10);
function oval(parent: Object3D, color: number, pos: Point, radii: Point) {
  const size = Math.max(...radii);
  const mesh = piece(parent, size < .12 ? bead : size < .2 ? button : disc, color, pos);
  mesh.scale.set(...radii);
  return mesh;
}
function box(parent: Object3D, color: number, pos: Point, size: Point, radius = .035) {
  return piece(parent, new RoundedBoxGeometry(...size, radius < .04 ? 1 : 2, radius), color, pos);
}
function cord(parent: Object3D, color: number, radius: number, points: Point[]) {
  const path = new CatmullRomCurve3(points.map(point => new Vector3(...point)));
  return piece(parent, new TubeGeometry(path, 16, radius, 6), color, [0, 0, 0]);
}

function hairpin(head: Object3D) {
  const pin = new Group();
  head.add(pin);
  pin.position.set(.84, .5, .78);
  pin.rotation.set(-.32, .25, -.18);
  for (const s of [-1, 1]) {
    // Knotted silk loops, with a tiny bell hanging below the jade bead.
    cord(pin, red, .033, [[0,0,0],[s*.14,.105,0],[s*.185,.025,0],[s*.1,-.02,0],[0,0,0]]);
    oval(pin, red, [s*.065,-.084,0], [.04,.107,.025]).rotation.z = s*.52;
    for (const dx of [-.04,.04]) {
      oval(head, 0xffb6a3, [s*(.48+dx),-.27,.976-dx*.25], [.014,.046,.014]).rotation.z = -.36;
    }
  }
  oval(pin, amber, [0,0,.025], [.086,.086,.053]);
  oval(pin, jade, [0,0,.07], [.06,.06,.035]);
  cord(pin, honey, .014, [[0,0,0],[.022,-.142,.04],[.043,-.224,.055]]);
  oval(pin, amber, [.043,-.224,.055], [.073,.076,.06]);
  oval(pin, ink, [.043,-.249,.11], [.015,.017,.009]);
}

function blossoms(tree: Group) {
  cord(tree, 0x81403c, .039, [[-2.05,1.1,-.57],[-2.34,1.85,-.58],[-2.59,2.7,-.58],[-2.53,3.07,-.56]]);
  cord(tree, 0x81403c, .024, [[-2.58,2.76,-.58],[-2.4,3.07,-.53],[-2.06,3.27,-.48],[-1.76,3.25,-.4]]);
  for (const [x,y,r] of [[-2.54,3.03,.17],[-2.29,3.17,.13],[-2.04,3.26,.18],[-1.78,3.24,.11],[-2.58,2.74,.1]]) {
    for (let i = 0; i < 5; i++) {
      const a = i * Math.PI * .4;
      const petal = piece(tree, bead, i%2 ? 0xff8f9f : 0xffb0a7,
        [x+Math.sin(a)*r*.62,y+Math.cos(a)*r*.62,-.36]);
      petal.scale.set(r*.44,r*.6,r*.31);
      petal.rotation.z = -a;
    }
    oval(tree, amber, [x,y,-.32], [r*.39,r*.39,r*.32]);
    oval(tree, jade, [x-r*.61,y+r*.71,-.45], [.064,.14,.043]).rotation.z = .88;
  }
}

function satchel(parent: Group) {
  cord(parent, 0xad5427, .039, [[.53,1.16,.25],[.4,1.05,.49],[.14,.9,.59],[-.27,.69,.55],[-.52,.77,.37]]);
  const bag = new Group();
  parent.add(bag);
  bag.position.set(-.29, .64, .61);
  bag.rotation.set(-.07, -.2, -.12);
  box(bag, honey, [0,0,0], [.67,.46,.24], .095);
  box(bag, amber, [0,.095,.05], [.69,.27,.22], .08);
  box(bag, 0xb45229, [0,-.028,.16], [.13,.17,.043], .025);
  oval(bag, cream, [0,-.045,.185], [.043,.043,.016]);
  for (const x of [-.22,-.154,.154,.22]) box(bag, cream, [x,.035,.161], [.042,.013,.008], .003);
}

function kite(parent: Group) {
  parent.position.set(2.02, 3.34, .18);
  parent.rotation.set(.09, -.19, -.26);
  // A slightly convex, two-colour paper diamond with a bowed tail.
  const panels: [Point, Point, Point, number][] = [
    [[0,.51,0],[-.4,.085,0],[0,.085,.13],red],
    [[0,.51,0],[0,.085,.13],[.4,.085,0],amber],
    [[0,-.49,0],[0,.085,.13],[-.4,.085,0],amber],
    [[0,-.49,0],[.4,.085,0],[0,.085,.13],red],
  ];
  for (const [a,b,c,color] of panels) {
    // Front, back and bevel edges make the folded paper visible from either side.
    const panel = new BufferGeometry();
    const points = [a,b,c].flat();
    const back = points.map((v,i) => i%3 === 2 ? v - .038 : v);
    const vertices = [...points, ...back];
    const faces = [0,1,2, 5,4,3, 0,3,4, 0,4,1, 1,4,5, 1,5,2, 2,5,3, 2,3,0];
    const positions = faces.flatMap(i => vertices.slice(i*3,i*3+3));
    panel.setAttribute('position', new Float32BufferAttribute(positions, 3));
    panel.computeVertexNormals();
    piece(parent,panel,color,[0,0,0]);
  }
  cord(parent,cream,.017,[[0,-.46,.018],[0,.085,.15],[0,.49,.02]]);
  cord(parent,cream,.017,[[-.38,.085,.02],[0,.085,.15],[.38,.085,.02]]);
  oval(parent, jade, [0,.085,.154],[.067,.067,.04]);
  cord(parent,honey,.016,[[0,-.47,0],[.14,-.71,0],[.08,-.95,.05],[-.03,-1.13,.08]]);
  for (const [x,y,color] of [[.094,-.63,jade],[.106,-.88,red],[-.018,-1.12,jade]]) {
    for(const sign of [-1,1]) oval(parent, color, [x+sign*.063,y,.056], [.085,.046,.025]).rotation.z = sign*.4;
  }
}

function deskDetails(clock: Group, pencils: Group) {
  clock.position.set(.47, 3.39, -1.37);
  oval(clock,red,[0,0,0],[.32,.32,.092]);
  oval(clock,cream,[0,0,.04],[.273,.273,.078]);
  for (let i=0;i<12;i++) {
    const a = i*Math.PI/6;
    oval(clock, i%3 ? honey : ink, [.221*Math.sin(a),.221*Math.cos(a),.092],[.016,.016,.009]);
  }
  for (const [angle,length] of [[1.02,.145],[-1.02,.185]]) {
    box(clock,ink,[Math.sin(angle)*length/2,Math.cos(angle)*length/2,.12],[.029,length,.016],.008).rotation.z = -angle;
  }
  oval(clock,red,[0,0,.136],[.036,.036,.013]);
  pencils.position.set(-1.8,1.21,1.12);
  piece(pencils,new CylinderGeometry(.158,.127,.307,20),jade,[0,.154,0]);
  piece(pencils,new CylinderGeometry(.164,.164,.044,20),amber,[0,.3,0]);
  for (const [i,color] of [red,amber,0x537cca].entries()) {
    const stick = new Group();
    pencils.add(stick);
    stick.position.set((i-1)*.075,.26,0);
    stick.rotation.z = (1-i)*.32;
    const y = i===1 ? .39 : .32;
    piece(stick,new CylinderGeometry(.034,.034,y,8),color,[0,y/2,0]);
    piece(stick,new CylinderGeometry(.009,.034,.07,8),cream,[0,y+.035,0]);
    piece(stick,new CylinderGeometry(0,.013,.03,8),ink,[0,y+.08,0]);
  }
}

function classroomDetails(desk: Group, windowFrame: Group, bear: Object3D) {
  // A string of folded paper pennants along the front edge of the desk.
  cord(desk, cream, .018, [[-1.71,1.085,1.71],[0,.86,1.71],[1.71,1.085,1.71]]);
  for (const [i,color] of [jade, amber, red, 0x519dd2, red, amber, jade].entries()) {
    const x = (i-3)*.46;
    const flag = piece(desk, new CylinderGeometry(.24,.24,.046,3), color, [x,.759+.09*x*x,1.71]);
    flag.rotation.set(Math.PI/2, 0, .18*x, 'ZYX');
    flag.scale.z = .87;
  }
  for (const x of [-1.71,1.71]) oval(desk, amber, [x,1.085,1.73], [.064,.064,.04]);
  for (let i = 0; i < 8; i++) {
    const a = i * Math.PI / 4;
    oval(windowFrame, amber, [1.99+.315*Math.sin(a),2.82+.315*Math.cos(a),-1.435], [.02,.059,.022]).rotation.z = -a;
  }
  for (const [x,y,r] of [[1.12,2.67,.145],[1.28,2.73,.18],[1.45,2.66,.117]]) {
    oval(windowFrame, 0xfffcf1, [x,y,-1.423], [r,r*.79,.065]);
  }
  for (const s of [-1, 1]) {
    oval(bear, red, [s*.119,1.36,.537], [.13,.099,.075]).rotation.z = .26*s;
    oval(bear, 0xf39071, [s*.556,2.416,.154], [.137,.148,.075]);
  }
  oval(bear, amber, [0,1.36,.605], [.074,.078,.066]);
}

// GLTFLoader strips Blender's punctuation from names. Bind targets by name,
// never by mesh order. Each rigid set is baked independently of animated bones.
function cluster(parent: Object3D, id: SceneWord, names: string[]) {
  const group = new Group();
  group.name = 'lesson-' + id;
  group.userData.word = id;
  parent.add(group);
  const members = new Set(names);
  for (const child of [...parent.children]) if (members.has(child.name)) group.add(child);
  return group;
}
function fixedParts(parent: Object3D, id: SceneWord, keep: Object3D[]) {
  const names = parent.children.filter(n => !keep.includes(n)).map(n => n.name);
  const parts = cluster(parent, id, names);
  batchClay(parts);
}

export function prepareWelcome(model: Group) {
  const sheep = model.getObjectByName('DonDon')!;
  const head = sheep.getObjectByName('Head')!;
  const hand = sheep.getObjectByName('Wave')!;
  const bag = cluster(sheep, 'bag', []);
  satchel(bag);
  const flying = cluster(model, 'kite', []);
  kite(flying);
  const tree = cluster(model, 'tree', ['part078','part079','part082','part086','part090']);
  blossoms(tree);
  hairpin(head);
  const parts = [
    flying, bag, tree,
    cluster(model, 'tram', ['part054']),
    cluster(model, 'cloud', ['Sphere022','part155','part156','part157','part158','part159']),
    cluster(model, 'lantern', ['Cone005','Cube012','part093','part094','part099','part100']),
    cluster(model, 'flower', ['part107','part108','part115','part116','part123','part124','part131','part132','part139','part140','part147','part148']),
  ];
  sheep.userData.word = 'sheep';
  fixedParts(head, 'sheep', head.children.filter(o => o.name.startsWith('Eye')));
  fixedParts(sheep, 'sheep', [bag, head, hand]);
  fixedParts(model, 'grass', [sheep, ...parts]);
  batchClay(hand);
  parts.forEach(batchClay);
  const smile = new Group();
  smile.name = 'Smile';
  smile.position.set(0,-.218,1.014);
  smile.visible = false;
  head.add(smile);
  oval(smile, ink, [0,-.051,0], [.124,.094,.034]);
  oval(smile, 0xff7883, [0,-.096,.025], [.079,.033,.015]);
  batchClay(smile);
  return flying;
}

export function prepareClassroom(model: Group) {
  const clock = cluster(model, 'clock', []);
  const pencils = cluster(model, 'pencil', []);
  deskDetails(clock, pencils);
  const desk = cluster(model, 'desk', ['Cube012','Cube013','Cone006','part100','part103','part104']);
  const windowFrame = cluster(model, 'window', ['Cube008','Cube009','Sphere','part025','part026','Sphere001','part027','part028','part029','part030','Cube010']);
  classroomDetails(desk, windowFrame, model.getObjectByName('Bear')!);
  const parts = [
    clock, pencils, desk, windowFrame,
    cluster(model, 'board', ['Cube006','Cube007','part006']),
    cluster(model, 'lantern', ['part031','Cone003','part034','part041']),
    cluster(model, 'book', ['part101','part105']),
    cluster(model, 'plant', ['part113']),
    cluster(model, 'mug', ['part110']),
    cluster(model, 'friend', ['Friend']),
  ];
  const seat = model.getObjectByName('MySeat')!;
  seat.userData.word = 'classmate';
  const decor = model.children.filter(n => n.name.startsWith('Decor'));
  fixedParts(model, 'room', [seat, ...decor, ...parts]);
  [...seat.children, ...decor, ...parts].forEach(batchClay);
}

export { box, oval, cord, piece, type Point };
