import { strict as assert } from 'node:assert';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { Box3, BoxGeometry, Group, InstancedMesh, Mesh, MeshStandardMaterial, Texture, Vector3 } from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { batchClay } from './batchClay';

test('Bắc Kinh giữ nguyên khung hình khi gộp các chi tiết tĩnh thành một lệnh vẽ', async () => {
  const data = readFileSync('public/models/cities.glb');
  const { scene } = await new GLTFLoader().parseAsync(Uint8Array.from(data).buffer, '');
  const city = scene.getObjectByName('beijing')!;
  city.position.set(3, -1, 1);
  city.rotation.y = .71;
  city.scale.set(2, .85, 1.2);
  city.visible = false;
  const before = new Box3().setFromObject(city, true);
  let count = 0;
  city.traverse(node => { if (node instanceof Mesh) count += node.geometry.index.count; });
  batchClay(city);
  const after = new Box3().setFromObject(city, true);
  assert.ok(after.min.distanceTo(before.min) < 1e-5 && after.max.distanceTo(before.max) < 1e-5);
  const meshes: Mesh[] = [];
  city.traverse(node => { if (node instanceof Mesh) meshes.push(node); });
  assert.equal(meshes.length, 1);
  assert.equal(meshes[0].geometry.index?.count, count);
  assert.ok(meshes[0].castShadow && meshes[0].receiveShadow);
  assert.equal(city.visible, false);
  assert.equal(scene.getObjectByName('beijing'), city);
});

test('Giữ màu tuyến tính của cả hai loại lưới và không gộp vật có ảnh phủ', () => {
  const group = new Group();
  const box = new BoxGeometry();
  const left = new Mesh(box, new MeshStandardMaterial({ color: 0x3b7cbd }));
  const right = new Mesh(box.toNonIndexed(), new MeshStandardMaterial({ color: 0xc65933 }));
  const poster = new Mesh(box, new MeshStandardMaterial({ map: new Texture() }));
  const instances = new InstancedMesh(box, left.material, 2);
  const mirrored = new Mesh(box, right.material);
  mirrored.scale.x = -1;
  group.add(left, right, poster, instances, mirrored);
  batchClay(group);
  assert.equal(group.children.length, 4);
  for (const untouched of [poster, instances, mirrored]) assert.equal(untouched.parent, group);
  const merged = group.children.at(-1) as Mesh;
  const colors = merged.geometry.getAttribute('color');
  for (const [index, source] of [[0, left], [colors.count - 1, right]] as const) {
    const expected = new Vector3().setFromColor(source.material.color);
    assert.ok(new Vector3().fromBufferAttribute(colors, index).distanceTo(expected) < 1e-6);
  }
});
