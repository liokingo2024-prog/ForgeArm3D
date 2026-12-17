import assert from 'node:assert/strict';
import test from 'node:test';
import * as THREE from 'three';
import { prepareGameExport } from './gameExport';

function fixture() {
  const root = new THREE.Group();
  const metal = new THREE.MeshStandardMaterial();
  const geometry = new THREE.SphereGeometry(0.02, 32, 24);
  geometry.computeTangents();
  for (const name of ['Part_Receiver', 'Part_Stock']) {
    const part = new THREE.Group();
    part.name = name;
    part.position.z = name === 'Part_Stock' ? 0.4 : 0.1;
    const pivot = new THREE.Group();
    pivot.rotation.x = 0.35;
    pivot.scale.set(1, 2, 1);
    for (const x of [-0.05, 0.05]) {
      const mesh = new THREE.Mesh(geometry, metal);
      mesh.position.set(x, 0.04, 0.02);
      pivot.add(mesh);
    }
    part.add(pivot);
    root.add(part);
  }
  const socket = new THREE.Object3D();
  socket.name = 'Socket_Shoulder';
  socket.position.z = 0.6;
  root.add(socket);
  return root;
}

function worldCorners(root: THREE.Object3D) {
  root.updateMatrixWorld(true);
  const corners: THREE.Vector3[] = [];
  root.traverse(node => {
    if (!(node instanceof THREE.Mesh)) return;
    const { index, attributes } = node.geometry;
    for (let i = 0; i < index.count; i++) {
      corners.push(new THREE.Vector3().fromBufferAttribute(attributes.position, index.getX(i)).applyMatrix4(node.matrixWorld));
    }
  });
  return corners;
}

test('FPS batches within each pivot while preserving the animated surface and original shared geometry', async () => {
  const original = fixture();
  const exported = original.clone();
  const before = await prepareGameExport(original, 'ultra', []);
  const after = await prepareGameExport(exported, 'fps', []);
  assert.equal(before.surfaces, 4);
  assert.equal(after.surfaces, 2);
  assert.equal(before.triangles, after.triangles);
  for (const scene of [original, exported]) scene.getObjectByName('Part_Stock')!.rotation.y = 1.1;
  const reference = worldCorners(original);
  const result = worldCorners(exported);
  assert.equal(result.length, reference.length);
  assert.ok(result.every((p, i) => p.distanceTo(reference[i]) < 1e-7));
  assert.equal(exported.getObjectByName('Socket_Shoulder')!.position.z, 0.6);
});

test('Mobile reduces geometry and keeps all vertex streams aligned and indexed', async () => {
  const scene = fixture();
  const before = await prepareGameExport(scene, 'ultra', []);
  const after = await prepareGameExport(scene, 'mobile', []);
  assert.ok(after.triangles < before.triangles * 0.6);
  assert.equal(after.surfaces, 2);
  scene.traverse(node => {
    if (!(node instanceof THREE.Mesh)) return;
    const { attributes, index } = node.geometry;
    const count = attributes.position.count;
    assert.equal(new Set(index.array).size, count);
    assert.ok(index.array.every((i: number) => i < count));
    for (const key of ['normal', 'tangent', 'uv']) assert.equal(attributes[key].count, count);
  });
});
