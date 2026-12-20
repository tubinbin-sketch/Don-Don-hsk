import type { Group } from 'three';
import type { SceneWord } from './sceneWords';

// Head yaw and pitch in local space. Positive pitch looks down at the desk.
const gaze: Partial<Record<SceneWord, [number, number]>> = {
  kite: [.36, -.2], cloud: [.23, -.26], tram: [.34, .17], bag: [-.15, .27],
  lantern: [-.33, -.05], tree: [-.35, -.15], flower: [-.27, .2], grass: [.1, .25],
};

export function bindWelcome(model: Group, kite: Group) {
  const head = model.getObjectByName('Head')!;
  const hand = model.getObjectByName('Wave')!;
  const smile = model.getObjectByName('Smile')!;
  const eyes = ['Eye1', 'Eye-1', 'EyeLight1', 'EyeLight-1'].map(name => {
    const eye = model.getObjectByName(name)!;
    return { eye, height: eye.scale.y };
  });
  const kiteY = kite.position.y, kiteTilt = kite.rotation.z;
  return (word: SceneWord | undefined, phase: number, lookX = 0, lookY = 0) => {
    const lift = Math.sin(phase);
    const direction = word && gaze[word];
    const cheer = word === 'cheer';
    const nod = Math.sin(phase * (cheer ? 4 : 2));
    head.rotation.y = lookX * .23 * (1 - lift) + lift * (direction ? direction[0] : .09 * nod);
    head.rotation.x = lookY * .13 * (1 - lift) + lift * (direction ? direction[1] : .14 * nod);
    head.rotation.z = .045 + lift * (cheer ? .17 : .08);
    hand.rotation.z = .42 + lift * (direction ? .56 : 1.07 + .44 * Math.sin(phase * 5));
    const flutter = word === 'kite' ? lift : 0;
    kite.position.y = kiteY + flutter * .18;
    kite.rotation.z = kiteTilt + flutter * .32 * Math.sin(phase * 4);
    // Brief happy expression on a deliberate tap, with no idle blink timer.
    const blink = Math.max(0, 1 - Math.abs(phase - .72) * 3.2);
    for (const { eye, height } of eyes) {
      eye.scale.y = height * (1 - blink * .95);
      eye.visible = !eye.name.startsWith('EyeLight') || blink < .18;
    }
    smile.visible = lift > .2;
    smile.scale.y = .25 + lift * (.75 + .24 * nod);
  };
}

export function bindClassroom(model: Group) {
  const student = model.getObjectByName('MySeat')!;
  const friend = model.getObjectByName('lesson-friend')!;
  const pencils = model.getObjectByName('lesson-pencil')!;
  const books = model.getObjectByName('lesson-book')!;
  const clock = model.getObjectByName('lesson-clock')!;
  return (word: SceneWord | undefined, phase: number) => {
    const lift = Math.sin(phase);
    const nod = lift * Math.sin(phase * 2);
    const left = word === 'classmate' || word === 'board' || word === 'pencil' || word === 'plant';
    const right = word === 'friend' || word === 'window' || word === 'mug' || word === 'clock';
    student.position.y = lift * (word === 'classmate' ? .14 : .035);
    student.rotation.z = left ? .065 * nod : -.067 * lift;
    friend.position.y = lift * (word === 'friend' ? .14 : .035);
    friend.rotation.z = right ? -.065 * nod : .067 * lift;
    pencils.rotation.z = word === 'pencil' ? .16 * nod : 0;
    books.position.y = word === 'book' ? .1 * lift : 0;
    clock.rotation.z = word === 'clock' ? .21 * nod : 0;
  };
}
