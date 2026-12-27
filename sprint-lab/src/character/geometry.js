// Unpacks the baked athlete (see tools/bake.mjs) into Three.js geometries.
import { BufferAttribute, BufferGeometry } from 'three';
import full from './athlete.bin';
import lite from './athlete-lite.bin';

const cache = {};

function unpack(packed) {
  // Typed views need 4-byte alignment, which an inlined buffer does not promise.
  const bytes = packed.slice();
  const headerSize = new DataView(bytes.buffer).getUint32(0, true);
  const header = JSON.parse(new TextDecoder().decode(bytes.subarray(4, 4 + headerSize)).trim());
  const base = 4 + headerSize;
  const parts = {};
  for (const h of header) {
    const n = h.vertices;
    const raw = new Int16Array(bytes.buffer, base + h.position, n * 3);
    const position = new Float32Array(n * 3);
    for (let i = 0; i < raw.length; i++) position[i] = (raw[i] / 32767) * 0.5 * h.scale[i % 3] + h.mid[i % 3];
    const g = new BufferGeometry();
    g.setAttribute('position', new BufferAttribute(position, 3));
    g.setAttribute('normal', new BufferAttribute(pad(new Int8Array(bytes.buffer, base + h.normal, n * 3)), 4, true));
    g.setAttribute('skinIndex', new BufferAttribute(new Uint8Array(bytes.buffer, base + h.skinIndex, n * 4), 4));
    g.setAttribute('skinWeight', new BufferAttribute(new Uint8Array(bytes.buffer, base + h.skinWeight, n * 4), 4, true));
    g.setAttribute('extra', new BufferAttribute(new Uint8Array(bytes.buffer, base + h.extra, n * 2), 2, true));
    g.setIndex(new BufferAttribute(new Uint16Array(bytes.buffer, base + h.index, h.indices), 1));
    parts[h.name] = g;
  }
  return parts;
}

// GPUs want vertex data on 4-byte boundaries: store xyz normals as xyzw.
function pad(src) {
  const out = new Int8Array((src.length / 3) * 4);
  for (let i = 0, j = 0; i < src.length; i += 3, j += 4) { out[j] = src[i]; out[j + 1] = src[i + 1]; out[j + 2] = src[i + 2]; }
  return out;
}

/** detail: 'full' for the player, 'lite' for the bots. Shared by every athlete. */
export function athleteParts(detail = 'full') {
  return (cache[detail] ??= unpack(detail === 'lite' ? lite : full));
}
