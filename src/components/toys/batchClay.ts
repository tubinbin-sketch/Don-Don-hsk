import {
  BufferAttribute, BufferGeometry, Matrix3, Matrix4, Mesh, MeshStandardMaterial, Vector3,
  type Object3D,
} from 'three';

/** Batch a single static part before its first render. Keep articulated joints outside this group. */
export function batchClay(group: Object3D): void {
  const meshes: Mesh<BufferGeometry, MeshStandardMaterial>[] = [];
  let vertices = 0, indices = 0;
  group.updateWorldMatrix(true, true);
  if (group.matrixWorld.determinant() <= 0) return;
  // The root may be an unselected model. Do not bake its visibility into its children.
  for (const child of group.children) child.traverseVisible(node => {
    // Mesh subclasses like InstancedMesh require their own instance transforms.
    if (!(node instanceof Mesh) || node.constructor !== Mesh || node.children.length) return;
    const { material, geometry } = node;
    if (!(material instanceof MeshStandardMaterial) || material.type !== 'MeshStandardMaterial'
      || !material.visible || material.transparent || material.vertexColors || material.emissive.getHex()
      || Object.values(material).some(value => value?.isTexture)) return;
    const { position, normal } = geometry.attributes;
    if (!position || !normal || node.morphTargetInfluences || node.matrixWorld.determinant() <= 0
      || geometry.drawRange.start || geometry.drawRange.count !== Infinity) return;
    meshes.push(node);
    vertices += position.count;
    indices += geometry.index?.count ?? position.count;
  });
  if (meshes.length < 2) return;

  const position = new Float32Array(vertices * 3);
  const normal = new Float32Array(vertices * 3);
  const color = new Float32Array(vertices * 3);
  const index = vertices < 65536 ? new Uint16Array(indices) : new Uint32Array(indices);
  const inverse = group.matrixWorld.clone().invert();
  const relative = new Matrix4(), normalMatrix = new Matrix3(), vector = new Vector3();
  let start = 0, offset = 0;
  for (const mesh of meshes) {
    relative.multiplyMatrices(inverse, mesh.matrixWorld);
    normalMatrix.getNormalMatrix(relative);
    const { attributes, index: source } = mesh.geometry;
    for (let i = 0; i < attributes.position.count; i++) {
      const at = (start + i) * 3;
      vector.fromBufferAttribute(attributes.position, i).applyMatrix4(relative).toArray(position, at);
      vector.fromBufferAttribute(attributes.normal, i).applyNormalMatrix(normalMatrix).toArray(normal, at);
      mesh.material.color.toArray(color, at);
    }
    const count = source?.count ?? attributes.position.count;
    for (let i = 0; i < count; i++) index[offset++] = start + (source ? source.getX(i) : i);
    start += attributes.position.count;
    // A GLB can share its original geometry and material with other parts.
    mesh.removeFromParent();
  }
  const geometry = new BufferGeometry();
  geometry.setIndex(new BufferAttribute(index, 1));
  geometry.setAttribute('position', new BufferAttribute(position, 3));
  geometry.setAttribute('normal', new BufferAttribute(normal, 3));
  geometry.setAttribute('color', new BufferAttribute(color, 3));
  const material = meshes[0].material.clone();
  material.color.set(0xffffff);
  material.vertexColors = true;
  const result = new Mesh(geometry, material);
  result.castShadow = result.receiveShadow = true;
  group.add(result);
}
