import { CylinderGeometry, Group, TorusGeometry } from 'three';
import type { Place } from '../home/dialogueScenes';
import type { SceneWord } from './sceneWords';
import { batchClay } from './batchClay';
import { box, oval, piece, cord, type Point } from './diorama';

const gold = 0xffb933, honey = 0xff8627, butter = 0xffdf81, milk = 0xfff5de, mint = 0x9ae5c8;
const cherry = 0xeb4036, jade = 0x138878, leaf = 0x5bab51, ink = 0x402b38, wood = 0xa95232;
const sky = 0x75ccef, navy = 0x275482, blue = 0x2b88ca, red = 0xa92736;
type Prop = (word: SceneWord, at: Point) => Group;

function pot(parent: Group, color: number, at: Point, top: number, foot: number, height: number) {
  return piece(parent, new CylinderGeometry(top, foot, height, 24), color, at);
}
function rim(parent: Group, color: number, at: Point, r: number, width = .025) {
  const mesh = piece(parent, new TorusGeometry(r, width, 6, 22), color, at);
  mesh.rotation.x = Math.PI / 2;
  return mesh;
}
function counters(set: Group, color: number) {
  for (const x of [-1.64,1.64]) {
    box(set, color, [x,.39,.4], [1.3,.8,1.16], .095);
    box(set, milk, [x,.825,.4], [1.46,.17,1.24], .07);
    for (const t of [-.4,-.2,0,.2,.4]) box(set, 0xffcc7b, [x+t,.37,.981], [.043,.48,.026]);
  }
}
function awning(set: Group, color: number) {
  for (const x of [-2.24, 2.24]) {
    pot(set, wood, [x,1.48,-.95], .09,.09,2.98);
    pot(set, gold, [x,.2,-.95], .118,.118,.37);
  }
  box(set, wood, [0,2.93,-.95], [4.96,.21,.17], .064);
  for (let i=-6; i<=6; i++) {
    const stripe = i % 2 ? milk : color;
    box(set, stripe, [i*.39,3.07,-.78], [.399,.17,.9], .056).rotation.x = .31;
    oval(set, stripe, [i*.39,2.941,-.354], [.199,.202,.084]);
  }
}

function restaurant(set: Group, prop: Prop) {
  counters(set, cherry);
  awning(set, red);
  const light = prop('lantern', [-1.31,2.265,-.48]);
  pot(light, gold, [0,0,0], .212,.212,.72);
  oval(light, cherry, [0,0,0], [.41,.386,.398]);
  for (let i=0;i<8;i++) {
    const a = Math.PI*i*.25;
    cord(light,gold,.013,[-.34,-.18,0,.18,.34].map(y => {
      const r = .409 * Math.sqrt(1 - y*y/.39/.39);
      return [r*Math.sin(a), y, r*Math.cos(a)];
    }));
  }
  pot(light, red, [0,-.486,0], .046,.095,.25);
  const bowl = prop('noodles', [1.62,.926,.52]);
  pot(bowl, milk, [0,.227,0], .52,.266,.405);
  pot(bowl, jade, [0,.061,0], .33,.31,.08);
  rim(bowl, cherry, [0,.385,0], .49);
  oval(bowl, wood, [0,.43,0], [.514,.045,.51]);
  for (let j=-3;j<=3;j++) {
    cord(bowl, butter, .028, Array.from({length: 9}, (_, i) => [
      (i-4)*.084, .483+.02*Math.cos(i+j), j*.091 +.036*Math.sin(i*1.6+j),
    ]));
  }
  for (const i of [-1,1]) {
    box(bowl, wood, [.21+i*.075,.84,0], [.041,1,.041]).rotation.z = -.405-i*.07;
    oval(bowl, leaf, [-.19,.51,i*.13], [.135,.069,.096]).rotation.z = -.45;
  }
  const glass = prop('water', [-1.65,.92,.53]);
  pot(glass, 0xbbe8ef, [0,.414,0], .338,.269,.814);
  pot(glass, blue, [0,.301,0], .325,.287,.478);
  rim(glass, milk, [0,.818,0], .337, .034);
  oval(glass, sky, [0,.819,0], [.31,.018,.31]);
  for (const [x,y] of [[.01,.25],[-.12,.39],[.09,.44]]) oval(glass, milk, [x,y,.293], [.033,.04,.026]);
  oval(glass, milk, [-.18,.594,.268], [.031,.165,.045]).rotation.z = .08;
}

function airport(set: Group, prop: Prop) {
  box(set, navy, [0,1.57,-1.1], [4.86,3.08,.19], .13);
  for (const x of [-1.56,0,1.56]) {
    box(set, sky, [x,1.69,-.99], [1.47,2.59,.13], .19);
    for (const offset of [-.3,0,.25])
      oval(set, milk,[x+offset,1.84,-.87],[.34,.31-Math.abs(offset)*.42,.113]);
  }
  box(set, blue, [-1.62,.42,.36], [1.37,.88,1.02], .1);
  box(set, milk, [-1.62,.9,.36], [1.49,.14,1.15], .05);
  const passport = prop('passport', [-1.64,1.536,.65]);
  passport.rotation.set(-.14,.21,-.09);
  box(passport, red, [0,0,0], [.88,1.115,.164],.067);
  box(passport, milk, [.039,0,.02], [.829,1.022,.121],.032);
  box(passport, red, [0,0,.084], [.87,1.11,.04]);
  rim(passport,gold,[0,.04,.134],.221).rotation.x = 0;
  const meridian = rim(passport,gold,[0,.04,.134],.221,.018);
  meridian.rotation.x = 0;
  meridian.scale.x = .45;
  for (const y of [-.053,.125]) box(passport,gold,[0,y,.139],[.41,.028,.018]);
  box(passport,gold,[0,-.32,.126],[.46,.061,.017]);
  const luggage = prop('suitcase', [1.62,.794,.33]);
  luggage.rotation.y = -.26;
  for (const s of [-1,1]) {
    oval(luggage, ink, [s*.38,-.666,0], [.11,.13,.12]);
    box(luggage, navy, [s*.237,.785,0], [.074,.64,.066]);
  }
  box(luggage, ink, [0,1.1,0], [.62,.149,.16],.066);
  box(luggage, honey, [0,0,0], [1.065,1.238,.57],.16);
  for (const x of [-.32, -.104,.104,.32]) box(luggage, gold, [x,0,.28], [.083,.934,.075],.04);
  box(luggage,milk,[.18,.185,.34],[.36,.228,.034]).rotation.z = .29;
  const plane = prop('plane', [1.48,2.57,-.12]);
  plane.rotation.set(.19,-.34,.26);
  oval(plane,milk,[0,0,0],[.83,.185,.194]);
  oval(plane,navy,[.564,.052,.095],[.15,.081,.075]);
  oval(plane,cherry,[-.585,.168,0],[.113,.32,.067]).rotation.z = .42;
  for (const z of [-1,1]) {
    oval(plane,milk,[-.11,.006,z*.4],[.185,.05,.485]).rotation.y = -.52*z;
    oval(plane,blue,[-.034,-.067,z*.404],[.183,.084,.1]);
    for (let i=-2;i<=2;i++) oval(plane,navy,[i*.136,.045,z*.178],[.043,.049,.037]);
  }
}

function market(set: Group, prop: Prop) {
  awning(set, jade);
  counters(set, wood);
  const apples = prop('apple',[-1.65,1.32,.515]);
  for (const s of [-1,1]) oval(apples, cherry, [s*.147,.015,0], [.34,.435,.41]).rotation.z=-s*.22;
  oval(apples,wood,[0,.455,0],[.046,.209,.049]).rotation.z=-.21;
  oval(apples,leaf,[.173,.566,0],[.232,.093,.091]).rotation.z=.43;
  oval(apples, milk, [-.285,.19,.331], [.068,.087,.035]).rotation.z=-.47;
  const eggs = prop('egg',[1.64,1.044,.54]);
  for (let i=-1;i<=1;i++) {
    oval(eggs, i ? milk : 0xffd3a2, [i*.367,.254,i*.02], [.208,.314,.224]).rotation.z= -i*.18;
    pot(eggs, jade, [i*.365,0,0], .234,.17,.234);
  }
  const basket = prop('basket', [1.536,2.05,-.37]);
  box(basket, honey,[0,0,0],[1.04,.52,.43],.09);
  for (const x of [-.36,-.18,0,.18,.36]) box(basket, butter, [x,0,.22], [.084,.327,.031]);
  box(basket, gold,[0,.241,0],[1.126,.111,.489],.062);
  cord(basket, jade, .046, [[-.38,.16,.26],[-.25,.575,.27],[0,.67,.27],[.25,.575,.27],[.38,.16,.26]]);
}

function school(set: Group, prop: Prop) {
  box(set, 0xf8c68a, [0,1.56,-1.13], [4.92,3.16,.23], .16);
  for (let x=-2;x<=2;x++) box(set,milk,[x,.56,-.98],[.986,1.26,.089]);
  const board = prop('board', [-1.43,2.121,-.92]);
  box(board, wood, [0,0,0],[1.824,1.42,.184],.09);
  box(board, 0x236359,[0,0,.057],[1.67,1.258,.168],.061);
  // 三 written in chalk.
  for (const [y,w] of [[.26,.637],[0,.542],[-.255,.832]]) box(board,milk,[0,y,.155],[w,.068,.046]);
  box(board, gold,[0,-.66,.13],[1.85,.1,.175],.036);
  box(board, milk,[-.425,-.561,.16],[.244,.062,.064]);
  const clock = prop('clock',[1.47,2.244,-.825]);
  oval(clock,cherry,[0,0,0],[.566,.566,.18]);
  oval(clock,milk,[0,0,.1],[.485,.485,.126]);
  for (let i=0;i<12;i++) {
    const a = i*Math.PI/6;
    oval(clock,ink,[.407*Math.sin(a),.407*Math.cos(a),.179],[.028,.028,.019]);
  }
  for (const [angle,r] of [[-1,.136],[.92,.197]]) {
    box(clock,ink,[Math.sin(angle)*r,Math.cos(angle)*r,.222],[.049,2*r,.034]).rotation.z = -angle;
  }
  oval(clock,gold,[0,0,.259],[.058,.058,.052]);
  for (const x of [-1.64,1.64]) {
    for (const dx of [-.46,.46]) box(set,wood,[x+dx,.4,.298],[.16,.86,.284]);
    box(set,0xf6ad53,[x,.732,.42],[1.358,.304,.965],.064);
    box(set,0xffd883,[x,.9,.42],[1.45,.133,1.044],.05);
  }
  const book = prop('book', [1.642,1.022,.61]);
  for (let i=0;i<3;i++) {
    const copy = new Group();
    book.add(copy);
    copy.rotation.y=(i-1)*.22;
    copy.position.y=.085+i*.213;
    const cover = [blue,cherry,jade][i];
    box(copy,cover,[0,0,0],[.97,.21,.68],.052);
    box(copy,milk,[.048,0,.054],[.88,.121,.639],.026);
  }
  pot(set,jade,[-1.64,1.217,.41],.239,.21,.49);
  for (const i of [-1,0,1]) box(set,[cherry,gold,blue][i+1],[-1.64+.13*i,1.55,.412],[.07,.64,.07]).rotation.z=-.29*i;
}

export function buildSetting(place: Place) {
  const setting = new Group();
  const set = new Group();
  setting.add(set);
  const prop: Prop = (word, at) => {
    const group = new Group();
    group.userData.word = word;
    group.position.set(...at);
    setting.add(group);
    return group;
  };
  box(set, place === 'airport' ? 0x539cca : wood, [0,-.171,0], [5.14,.29,2.85], .136);
  box(set, place === 'airport' ? mint : 0xffd897, [0,-.039,0], [5.035,.091,2.753], .04);
  ({ restaurant, airport, market, school })[place](set, prop);
  // Bake the scenery once and keep exactly three independent ray targets.
  for (const layer of setting.children) batchClay(layer);
  return setting;
}
