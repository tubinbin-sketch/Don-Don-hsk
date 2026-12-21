import { Group, Mesh, type Object3D } from 'three';
import { batchClay } from './batchClay';

export type Reaction = 'celebrate' | 'encourage';

// Both GLBs share a clay doll template. The exporter names individual
// pieces "part.001" etc., so use the template's local facial landmarks.
export function bindActor(model: Object3D) {
  // The study diorama contains a seated version of the doll among desk props.
  if (model.name === 'study') return;
  const headParts = model.children.filter(part =>
    part instanceof Mesh && part.position.y > 1.4 && Math.abs(part.position.x) < .68);
  const eyes = headParts.filter(({ position: p }) =>
    p.z > .52 && (Math.abs(p.y - 1.78) < .005 || Math.abs(p.y - 1.81) < .005) && Math.abs(p.x) > .16);
  const mouth = headParts.filter(({ position: p }) =>
    p.z > .52 && Math.abs(p.y - 1.66) < .02 && Math.abs(p.x) < .12);
  // Do not subdivide props, or a redesigned actor with different landmarks.
  if (eyes.length !== 4 || mouth.length !== 2) return;

  function joint(name: string, parts: Object3D[], y: number, z: number) {
    const pivot = new Group();
    pivot.name = name;
    pivot.position.set(0, y, z);
    for (const piece of parts) {
      piece.position.sub(pivot.position);
      pivot.add(piece);
    }
    batchClay(pivot);
    return pivot;
  }
  const lids = joint('eyes', eyes, 1.78, .55);
  const smile = joint('smile', mouth, 1.66, .58);
  const head = joint('head', headParts.filter(piece => piece.parent === model), 1.38, 0);
  for (const part of [lids, smile]) part.position.sub(head.position);
  head.add(lids, smile);
  batchClay(model);
  model.add(head);

  return (reaction: Reaction | undefined, phase: number) => {
    const success = reaction === 'celebrate';
    const retry = reaction === 'encourage';
    // Hold a gentle expression while the answer is displayed. Phase zero
    // also works as a still pose for low-motion and backgrounded views.
    const lift = Math.sin(phase);
    const nod = lift * Math.sin(4 * phase);
    head.rotation.x = success ? .21 * nod : retry ? -.06 * lift : 0;
    head.rotation.z = retry ? .105 + .12 * lift : success ? -.065 * lift : 0;
    head.rotation.y = retry ? -.09 * lift : 0;
    lids.scale.y = success ? .82 - .65 * lift ** 4 : retry ? 1.08 : 1;
    smile.scale.x = success ? 1.14 + .1 * lift : 1;
    smile.scale.y = success ? 1.28 + .2 * lift : 1;
  };
}
