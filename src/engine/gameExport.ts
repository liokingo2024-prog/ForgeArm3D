import * as THREE from 'three';
import { mergeGeometries, mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';
import type { ExportMode } from '../types/weapon';

type Simplifier = typeof import('meshoptimizer/simplifier').MeshoptSimplifier;

// The simplifier returns indices into the original buffers. Compact all
// attributes together so the GPU never receives the discarded vertices.
function mobileGeometry(source: THREE.BufferGeometry, simplifier: Simplifier) {
  const { position, normal, uv } = source.attributes;
  const index = source.getIndex();
  if (!index || !(position.array instanceof Float32Array) || index.count < 96 || !normal || !uv) return source;
  const features = new Float32Array(position.count * 5);
  for (let i = 0; i < position.count; i++) {
    features.set([normal.getX(i), normal.getY(i), normal.getZ(i), uv.getX(i), uv.getY(i)], i * 5);
  }
  // Keep broad flat faces planar. Collapsing their corners onto a bevel
  // stretches a bright reflection across the entire panel.
  const locked = new Uint8Array(position.count);
  const triangle = new THREE.Triangle();
  const n = new THREE.Vector3(), other = new THREE.Vector3();
  for (let i = 0; i < index.count; i += 3) {
    const a = index.getX(i), b = index.getX(i + 1), c = index.getX(i + 2);
    n.fromBufferAttribute(normal, a);
    if (n.dot(other.fromBufferAttribute(normal, b)) < 0.999 ||
        n.dot(other.fromBufferAttribute(normal, c)) < 0.999) continue;
    triangle.a.fromBufferAttribute(position, a);
    triangle.b.fromBufferAttribute(position, b);
    triangle.c.fromBufferAttribute(position, c);
    if (triangle.getArea() > 0.00001) locked[a] = locked[b] = locked[c] = 1;
  }
  // Aim for 20% of the triangles, stopping early on high-error surfaces.
  // Absolute error is measured in the model's metre coordinate system.
  const [indices] = simplifier.simplifyWithAttributes(
    new Uint32Array(index.array), position.array, 3, features, 5,
    [0.0025, 0.0025, 0.0025, 0.006, 0.006], locked,
    Math.floor(index.count / 15) * 3, 0.001, ['ErrorAbsolute', 'Permissive', 'Prune']
  );
  if (indices.length < 12 || indices.length >= index.count) return source;
  const result = new THREE.BufferGeometry();
  const [remap, count] = simplifier.compactMesh(indices);
  for (const [name, attr] of Object.entries(source.attributes)) {
    const size = attr.itemSize;
    const array = attr.array.slice(0, count * size);
    for (let i = 0; i < remap.length; i++) {
      if (remap[i] < count) array.set(attr.array.subarray(i * size, (i + 1) * size), remap[i] * size);
    }
    result.setAttribute(name, new THREE.BufferAttribute(array, size, attr.normalized));
  }
  result.setIndex(new THREE.BufferAttribute(count < 65535 ? new Uint16Array(indices) : indices, 1));
  return result;
}

// Only operate on the export clone, after baking tangents. Baking a local
// transform into the vertices must never cross an animated pivot or socket.
export async function prepareGameExport(root: THREE.Object3D, mode: ExportMode, owned: THREE.BufferGeometry[]) {
  const simplifier = mode === 'mobile'
    ? (await import('meshoptimizer/simplifier')).MeshoptSimplifier
    : undefined;
  if (simplifier) {
    if (!simplifier.supported) throw new Error('Mobile export requires WebAssembly. Choose FPS Optimized or Ultra.');
    await simplifier.ready;
  }
  root.updateMatrixWorld(true);
  if (mode !== 'ultra') {
    for (const part of root.children.filter(node => node.name.startsWith('Part_'))) {
      const inverse = part.matrixWorld.clone().invert();
      const batches = new Map<THREE.Material, THREE.Mesh[]>();
      const emptyGroups: THREE.Group[] = [];
      part.traverseVisible(node => {
        if (node !== part && node instanceof THREE.Group) emptyGroups.push(node);
        if (!(node instanceof THREE.Mesh) || node.children.length || node instanceof THREE.SkinnedMesh ||
            Array.isArray(node.material) || node.material.transparent || node.matrixWorld.determinant() <= 0) return;
        const group = batches.get(node.material) ?? [];
        group.push(node);
        batches.set(node.material, group);
      });
      for (const [material, meshes] of batches) {
        if (meshes.length === 1 && !simplifier) continue;
        const pieces = meshes.map(mesh => {
          const geo = mesh.geometry.index ? mesh.geometry.clone() : mergeVertices(mesh.geometry, 1e-7);
          geo.applyMatrix4(new THREE.Matrix4().multiplyMatrices(inverse, mesh.matrixWorld));
          return geo;
        });
        const merged = mergeGeometries(pieces);
        for (const piece of pieces) piece.dispose();
        if (!merged) continue;
        owned.push(merged);
        const geometry = simplifier ? mobileGeometry(merged, simplifier) : merged;
        if (geometry !== merged) owned.push(geometry);
        const batch = new THREE.Mesh(geometry, material);
        batch.name = part.name + '_' + material.name;
        part.add(batch);
        for (const mesh of meshes) mesh.removeFromParent();
      }
      for (const group of emptyGroups.reverse()) {
        if (!group.children.length && (!group.name || group.name.startsWith('slot_'))) group.removeFromParent();
      }
    }
  }
  let surfaces = 0, triangles = 0;
  root.traverseVisible(node => {
    if (!(node instanceof THREE.Mesh)) return;
    surfaces += Array.isArray(node.material) ? node.geometry.groups.length : 1;
    triangles += (node.geometry.index?.count ?? node.geometry.attributes.position.count) / 3;
  });
  return { mode, surfaces, triangles };
}
