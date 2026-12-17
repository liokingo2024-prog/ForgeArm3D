import * as THREE from 'three';
import { ConvexGeometry } from 'three/examples/jsm/geometries/ConvexGeometry.js';
import { toCreasedNormals } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

const UV_DENSITY = 3.2;

/** Smooth the sweep around a fillet without rounding over intentional corners.
 * Three's crease helper hashes positions to hundredths. Use a temporary position
 * buffer in millimetres so a pair of neighbouring details never gets welded.
 */
export function smoothFillets(geometry: THREE.ExtrudeGeometry): void {
  const positions = geometry.getAttribute('position');
  const scratch = new THREE.BufferGeometry();
  scratch.setAttribute('position', positions.clone());
  scratch.scale(1000, 1000, 1000);
  const { normal } = toCreasedNormals(scratch, Math.PI * 0.31).attributes;
  geometry.setAttribute('normal', normal);
}

// Build the topology once. At each corner, three inset face vertices meet
// in a triangle. This keeps a full bevel down to 44 triangles per box.
function makeBevelTemplate(): THREE.BufferGeometry {
  const corners: THREE.Vector3[] = [];
  for (const x of [-1, 1]) {
    for (const y of [-1, 1]) {
      for (const z of [-1, 1]) {
        corners.push(new THREE.Vector3(x, y / 2, z / 2));
        corners.push(new THREE.Vector3(x / 2, y, z / 2));
        corners.push(new THREE.Vector3(x / 2, y / 2, z));
      }
    }
  }
  return new ConvexGeometry(corners);
}

const bevelTemplate = makeBevelTemplate();

export function edgeBox(width: number, height: number, depth: number): THREE.BufferGeometry {
  const radius = Math.min(0.00085, Math.min(width, height, depth) * 0.19);
  const geo = new THREE.BufferGeometry().copy(bevelTemplate);
  const { position, normal } = geo.attributes;
  const uv = new THREE.Float32BufferAttribute(new Float32Array(position.count * 2), 2);
  const inset = (v: number, size: number) => Math.sign(v) * (size / 2 - (Math.abs(v) === 1 ? 0 : radius));
  for (let i = 0; i < position.count; i++) {
    const a = position.getX(i), b = position.getY(i), c = position.getZ(i);
    const x = inset(a, width), y = inset(b, height), z = inset(c, depth);
    // Project each triangle as a unit before smoothing the edge normals.
    const nx = Math.abs(normal.getX(i)), ny = Math.abs(normal.getY(i)), nz = Math.abs(normal.getZ(i));
    const end = nz > nx && nz > ny;
    uv.setXY(i, (end ? x : z) * UV_DENSITY, (ny > nx && !end ? x : y) * UV_DENSITY);
    normal.setXYZ(i, Math.trunc(a), Math.trunc(b), Math.trunc(c));
    position.setXYZ(i, x, y, z);
  }
  geo.setAttribute('uv', uv);
  return geo;
}

// At the poles each lathe quad has only one real triangle. Duplicated
// profile rings also separate UV islands without leaving a zero-area strip.
export function trimLathe(geo: THREE.LatheGeometry): void {
  const { points, segments } = geo.parameters;
  const index = geo.getIndex()!;
  const triangles: number[] = [];
  for (let i = 0; i < segments; i++) {
    for (let j = 0; j < points.length - 1; j++) {
      if (points[j].equals(points[j + 1])) continue;
      const base = (i * (points.length - 1) + j) * 6;
      for (let k = 0; k < 2; k++) {
        if (points[j + k].x === 0) continue;
        const offset = base + k * 3;
        triangles.push(index.getX(offset), index.getX(offset + 1), index.getX(offset + 2));
      }
    }
  }
  geo.setIndex(triangles);
}

/** Two narrow rings catch a highlight on the rim. The long wall retains a
 * constant slope and the end faces stay planar, even for very thin trim. */
export function turnedCylinder(top: number, bottom: number, height: number, segments: number): THREE.BufferGeometry {
  const half = height / 2;
  const bevel = Math.min(0.0007, top * 0.14, bottom * 0.14, height * 0.16);
  const slope = (bottom - top) / height;
  const rings = [
    [0, -half], [bottom - bevel, -half], [bottom - bevel, -half],
    [bottom - slope * bevel, -half + bevel],
    [top + slope * bevel, half - bevel], [top - bevel, half], [top - bevel, half], [0, half],
  ];
  const geo = new THREE.LatheGeometry(rings.map(([r, y]) => new THREE.Vector2(r, y)), segments);
  trimLathe(geo);
  const { normal, uv, position } = geo.attributes;
  const length = Math.hypot(height, bottom - top);
  const perimeter = Math.PI * (top + bottom);
  const radial = height / length;
  const axial = (bottom - top) / length;
  for (let s = 0; s <= segments; s++) {
    const angle = (s / segments) * Math.PI * 2;
    for (let j = 0; j < rings.length; j++) {
      const i = s * rings.length + j;
      if (j < 3 || j > 4) {
        normal.setXYZ(i, 0, j < 3 ? -1 : 1, 0);
        if (j !== 2 && j !== 5) {
          uv.setXY(i, position.getX(i) * UV_DENSITY, position.getZ(i) * UV_DENSITY);
          continue;
        }
      } else {
        normal.setXYZ(i, Math.sin(angle) * radial, axial, Math.cos(angle) * radial);
      }
      const along = j === 2 ? -bevel : j === 5 ? length + bevel : j === 3 ? 0 : length;
      uv.setXY(i, along * UV_DENSITY, s / segments * perimeter * UV_DENSITY);
    }
  }
  return geo;
}

// Project flat caps along the axis. Cylindrical walls need a separate UV
// chart per face or their triangles collapse to lines in the normal map.
function projectFastenerUV(geo: THREE.BufferGeometry): void {
  const { position, uv } = geo.attributes;
  for (let i = 0; i < position.count; i += 3) {
    const dx = position.getX(i + 1) - position.getX(i);
    const dz = position.getZ(i + 1) - position.getZ(i);
    const area = dx * (position.getZ(i + 2) - position.getZ(i))
      - dz * (position.getX(i + 2) - position.getX(i));
    const wall = Math.abs(area) < 1e-12;
    const useX = Math.abs(dx) > Math.abs(dz);
    for (let j = i; j < i + 3; j++) {
      const u = wall && !useX ? position.getZ(j) : position.getX(j);
      const v = wall ? position.getY(j) : position.getZ(j);
      uv.setXY(j, u * UV_DENSITY, v * UV_DENSITY);
    }
  }
}

/** Shallow domed caps for solid pins. */
export function cappedPin(radius: number, length: number): THREE.BufferGeometry {
  const h = length / 2;
  const lip = Math.min(radius * 0.5, h * 0.5);
  const end = [
    new THREE.Vector2(0, h),
    new THREE.Vector2(radius * 0.66, h - lip * 0.22),
    new THREE.Vector2(radius, h - lip),
  ];
  const geo = new THREE.LatheGeometry([...end.map(p => new THREE.Vector2(p.x, -p.y)), ...end.reverse()], 16);
  trimLathe(geo);
  const { normal } = geo.attributes;
  for (let i = 0; i < normal.count; i += 6) {
    normal.setXYZ(i, 0, -1, 0);
    normal.setXYZ(i + 5, 0, 1, 0);
  }
  const flat = geo.toNonIndexed();
  projectFastenerUV(flat);
  return flat;
}

/** Recessed six-sided drive, polished lip and dark well in one closed mesh.
 * Both ends are detailed so mirrored instances can share the geometry. */
export function socketHead(radius: number, height: number): THREE.BufferGeometry {
  const h = height / 2;
  const d = Math.min(height * 0.24, radius * 0.32);
  const end = [
    [0, h - d], [radius * 0.4, h - d], [radius * 0.4, h - d * 0.23],
    [radius * 0.48, h], [radius * 0.81, h], [radius, h - d * 0.65],
  ];
  const profile = [...end.map(([r, y]) => [r, -y]), ...end.slice().reverse()];
  const sides = 12;
  const geo = new THREE.LatheGeometry(profile.map(([r, y]) => new THREE.Vector2(r, y)), sides);
  trimLathe(geo);
  const { position } = geo.attributes;
  const tint = new THREE.Uint8BufferAttribute(new Uint8Array(position.count * 3), 3, true);
  for (let i = 0; i < position.count; i++) {
    const ring = i % profile.length;
    const band = Math.min(ring, profile.length - ring - 1);
    // Place alternate vertices on the chord of a hexagon inside the round lip.
    if (band <= 3 && Math.floor(i / profile.length) % 2 === 1) {
      position.setX(i, position.getX(i) * Math.cos(Math.PI / 6));
      position.setZ(i, position.getZ(i) * Math.cos(Math.PI / 6));
    }
    const value = [0.045, 0.045, 0.18, 0.85, 1, 0.62][band];
    tint.setXYZ(i, value, value, value);
  }
  geo.setAttribute('color', tint);
  // Split normals at the lip and in the recess so the drive stays faceted.
  const flat = geo.toNonIndexed();
  projectFastenerUV(flat);
  flat.computeVertexNormals();
  return flat;
}

/** Staggered relief on both grip panels in a single draw call. */
export function checkering(x: number, width: number, length: number): THREE.BufferGeometry {
  const pitch = width / 4;
  const rows = Math.max(1, Math.floor(length / pitch) * 2 - 1);
  const diamond = new THREE.OctahedronGeometry(1);
  diamond.scale(0.00065, pitch * 0.45, pitch * 0.45);
  const points = diamond.attributes.position;
  const vertices: number[] = [];
  const uvs: number[] = [];
  for (const side of [-1, 1]) {
    for (let row = 0; row < rows; row++) {
      const count = 4 - (row % 2);
      for (let column = 0; column < count; column++) {
        for (let i = 0; i < points.count; i++) {
          const y = points.getY(i) + (row - (rows - 1) / 2) * pitch / 2;
          const z = points.getZ(i) + (column - (count - 1) / 2) * pitch;
          vertices.push(side * x + points.getX(i), y, z);
          uvs.push(z * UV_DENSITY, y * UV_DENSITY);
        }
      }
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(vertices, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.computeVertexNormals();
  return geo;
}
