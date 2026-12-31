import fs from 'node:fs/promises';
import path from 'node:path';
import multer from 'multer';
import { config } from '../config.js';
import { bad } from '../lib/errors.js';
import { token } from '../lib/util.js';

export const receiveModel = multer({ storage: multer.memoryStorage(), limits: { fileSize: 40 * 1024 * 1024, files: 1 } }).single('file');
export const MODEL_URL = /^\/uploads\/models\/[a-f0-9]{24}\.glb$/;

const MAX_TRIANGLES = 1_500_000;
export const MAX_MESHES = 500;
const PACKED = 'EXT_meshopt_compression';
const SIZE = { 5120: 1, 5121: 1, 5122: 2, 5123: 2, 5125: 4, 5126: 4 };
const WIDTH = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4 };
/** Needed to read the shape. Extensions about looks or light may be there too; they are left out. */
const SHAPE = ['KHR_mesh_quantization', PACKED];
const IGNORED = /^(KHR_(materials_|texture_|lights_)|EXT_texture_|EXT_lights_|MSFT_texture_dds$)/;

const isInt = (v) => Number.isInteger(v) && v >= 0;
const numbers = (v, n) => (Array.isArray(v) && v.length === n && v.every(Number.isFinite) ? v : undefined);
const list = (v) => (Array.isArray(v) ? v : []);
const text = (v) => (typeof v === 'string' ? v.replace(/[\u0000-\u001f<>]/g, '').slice(0, 100) : undefined);
const only = (o) => Object.fromEntries(Object.entries(o).filter(([, v]) => v !== undefined));
const broken = () => bad('This 3D file is damaged. Export it again as GLB.');

/** A GLB, or a glTF with everything inside it. */
function open(buffer) {
  let json;
  let bin = null;
  if (buffer.length > 20 && buffer.readUInt32LE(0) === 0x46546c67) {
    if (buffer.readUInt32LE(4) !== 2) throw bad('This is an old kind of GLB. Export it as glTF 2.0.');
    for (let at = 12; at + 8 <= buffer.length; ) {
      const size = buffer.readUInt32LE(at);
      const kind = buffer.readUInt32LE(at + 4);
      const part = buffer.subarray(at + 8, at + 8 + size);
      if (part.length !== size) throw broken();
      if (kind === 0x4e4f534a) json ??= part;
      if (kind === 0x004e4942) bin ??= part;
      at += 8 + size;
    }
  } else if (/^\s*\{/.test(buffer.subarray(0, 64).toString('utf8').replace(/^\uFEFF/, ''))) json = buffer;
  if (!json) throw bad('This is not a 3D file the shop can read. Use a GLB or glTF file.');
  try {
    json = JSON.parse(json.toString('utf8').replace(/^\uFEFF/, ''));
  } catch {
    throw broken();
  }
  if (!json || typeof json !== 'object' || !String(json.asset?.version || '').startsWith('2')) throw bad('This is not a glTF 2.0 file. Export it again as GLB.');
  const buffers = list(json.buffers).map((b, i) => {
    if (typeof b?.uri === 'string') {
      const m = /^data:[\w./+-]*;base64,/.exec(b.uri);
      if (!m) throw bad('Parts of this shoe are in other files. Export it as one GLB file.');
      return Buffer.from(b.uri.slice(m[0].length), 'base64');
    }
    return i === 0 ? bin : null;
  });
  return { json, buffers };
}

/**
 * Read the shape out of an uploaded file and write a new, small GLB with nothing
 * else in it: no pictures, no links, no scripts or extra data. The shop puts its
 * own materials on the shoe, so nothing that is seen gets lost.
 */
export function cleanModel(buffer) {
  const { json, buffers } = open(buffer);
  for (const x of list(json.extensionsRequired)) {
    if (x === 'KHR_draco_mesh_compression') throw bad('This file is packed with Draco. Export it again without compression.');
    if (!SHAPE.includes(x) && !IGNORED.test(x)) throw bad(`This file needs “${text(String(x))}”, which the shop cannot show. Export it as a plain GLB.`);
  }

  const out = { asset: { version: '2.0', generator: 'Danny & Jones' }, scene: 0, scenes: [{ nodes: [] }], nodes: [], meshes: [], accessors: [], bufferViews: [], buffers: [] };
  const chunks = [];
  let length = 0;
  const used = new Set();
  const add = (data) => {
    const at = length;
    const pad = (4 - (data.length % 4)) % 4;
    chunks.push(data, Buffer.alloc(pad));
    length += data.length + pad;
    return at;
  };
  const cut = (index, from, size) => {
    const b = buffers[index];
    if (!b || !isInt(from) || !isInt(size) || from + size > b.length) throw broken();
    return b.subarray(from, from + size);
  };

  const views = new Map();
  const packedView = (index, view) => {
    if (!views.has(index)) {
      const p = view.extensions[PACKED];
      if (!isInt(p.count) || !isInt(p.byteStride) || p.byteStride < 1 || p.byteStride > 256 || p.count * p.byteStride > 200e6 || !['ATTRIBUTES', 'TRIANGLES', 'INDICES'].includes(p.mode)) throw broken();
      const data = cut(p.buffer, p.byteOffset || 0, p.byteLength);
      const at = add(data);
      used.add(PACKED);
      out.bufferViews.push({
        buffer: 0, byteOffset: at, byteLength: data.length, ...(p.mode === 'ATTRIBUTES' ? { byteStride: p.byteStride } : {}),
        extensions: { [PACKED]: only({ buffer: 0, byteOffset: at, byteLength: data.length, byteStride: p.byteStride, count: p.count, mode: p.mode, filter: ['NONE', 'OCTAHEDRAL', 'QUATERNION', 'EXPONENTIAL'].includes(p.filter) ? p.filter : undefined }) },
      });
      views.set(index, { id: out.bufferViews.length - 1, size: p.count * p.byteStride, stride: p.mode === 'ATTRIBUTES' ? p.byteStride : 0 });
    }
    return views.get(index);
  };

  const accessors = new Map();
  /** Copy the numbers of one accessor; each gets a tidy place of its own. */
  const accessor = (index, type) => {
    if (accessors.has(index + type)) return accessors.get(index + type);
    const a = json.accessors?.[index];
    const view = json.bufferViews?.[a?.bufferView];
    const unit = SIZE[a?.componentType];
    if (!a || !unit || a.type !== type || !isInt(a.count) || a.count < 1 || a.sparse || !view) throw broken();
    const width = unit * WIDTH[type];
    const from = a.byteOffset || 0;
    const row = { componentType: a.componentType, type, count: a.count, ...(a.normalized ? { normalized: true } : {}), ...(type === 'VEC3' ? only({ min: numbers(a.min, 3), max: numbers(a.max, 3) }) : {}) };
    if (type === 'VEC3' && a.componentType !== 5126) used.add('KHR_mesh_quantization');
    if (view.extensions?.[PACKED]) {
      const v = packedView(a.bufferView, view);
      if (!isInt(from) || from + (v.stride || width) * (a.count - 1) + width > v.size) throw broken();
      out.accessors.push({ ...row, bufferView: v.id, byteOffset: from });
    } else {
      const stride = view.byteStride || width;
      const whole = cut(view.buffer, view.byteOffset || 0, view.byteLength);
      if (!isInt(from) || !isInt(stride) || stride < width || from + stride * (a.count - 1) + width > whole.length) throw broken();
      // Rows of a table start at a multiple of four
      const step = type === 'SCALAR' ? width : Math.ceil(width / 4) * 4;
      const data = Buffer.alloc(step * a.count);
      for (let i = 0; i < a.count; i++) whole.copy(data, i * step, from + i * stride, from + i * stride + width);
      if (a.componentType === 5126) for (let i = 0; i < data.length; i += 4) if (!Number.isFinite(data.readFloatLE(i))) throw broken();
      out.bufferViews.push({ buffer: 0, byteOffset: add(data), byteLength: data.length, ...(type === 'SCALAR' ? {} : { byteStride: step }) });
      out.accessors.push({ ...row, bufferView: out.bufferViews.length - 1 });
    }
    const made = { id: out.accessors.length - 1, count: a.count };
    accessors.set(index + type, made);
    return made;
  };

  const meshes = new Map();
  const mesh = (index) => {
    if (!meshes.has(index)) {
      const m = json.meshes?.[index];
      if (!m) throw broken();
      let triangles = 0;
      const primitives = [];
      for (const p of list(m.primitives)) {
        const mode = p?.mode ?? 4;
        if (![4, 5, 6].includes(mode)) continue; // points and lines
        if (p.extensions?.KHR_draco_mesh_compression) throw bad('This file is packed with Draco. Export it again without compression.');
        const position = accessor(p.attributes?.POSITION, 'VEC3');
        const normal = p.attributes.NORMAL === undefined ? null : accessor(p.attributes.NORMAL, 'VEC3');
        const indices = p.indices === undefined ? null : accessor(p.indices, 'SCALAR');
        if (normal && normal.count !== position.count) throw broken();
        const n = (indices || position).count;
        triangles += mode === 4 ? Math.floor(n / 3) : Math.max(0, n - 2);
        primitives.push({ attributes: { POSITION: position.id, ...(normal ? { NORMAL: normal.id } : {}) }, ...(indices ? { indices: indices.id } : {}), ...(mode === 4 ? {} : { mode }) });
      }
      if (primitives.length) out.meshes.push(only({ name: text(m.name), primitives }));
      meshes.set(index, { id: primitives.length ? out.meshes.length - 1 : undefined, count: primitives.length, triangles });
    }
    return meshes.get(index);
  };

  let triangles = 0;
  let count = 0;
  const seen = new Set();
  const node = (index, depth) => {
    const n = json.nodes?.[index];
    if (!n || seen.has(index) || depth > 100 || seen.size > 5000) throw broken();
    seen.add(index);
    const row = only({ name: text(n.name), matrix: numbers(n.matrix, 16) });
    if (!row.matrix) Object.assign(row, only({ translation: numbers(n.translation, 3), rotation: numbers(n.rotation, 4), scale: numbers(n.scale, 3) }));
    if (n.mesh !== undefined) {
      const m = mesh(n.mesh);
      if (m.id !== undefined) row.mesh = m.id;
      triangles += m.triangles;
      count += m.count;
      if (triangles > MAX_TRIANGLES || count > MAX_MESHES) throw bad(`This model is too detailed for a website. Keep it under ${MAX_TRIANGLES.toLocaleString('en-IN')} triangles and ${MAX_MESHES} pieces.`);
    }
    const id = out.nodes.push(row) - 1;
    const children = list(n.children).map((c) => node(c, depth + 1));
    if (children.length) row.children = children;
    return id;
  };
  const scene = json.scenes?.[json.scene || 0];
  if (!scene) throw broken();
  out.scenes[0].nodes = list(scene.nodes).map((n) => node(n, 0));
  if (!count) throw bad('There is no shape in this file.');

  out.buffers.push({ byteLength: length });
  if (used.size) out.extensionsUsed = out.extensionsRequired = [...used];
  const head = Buffer.from(JSON.stringify(out));
  const jsonPart = Buffer.concat([head, Buffer.alloc((4 - (head.length % 4)) % 4, 0x20)]);
  const top = Buffer.alloc(20);
  [0x46546c67, 2, 28 + jsonPart.length + length, jsonPart.length, 0x4e4f534a].forEach((v, i) => top.writeUInt32LE(v, i * 4));
  const mid = Buffer.alloc(8);
  mid.writeUInt32LE(length, 0);
  mid.writeUInt32LE(0x004e4942, 4);
  return { data: Buffer.concat([top, jsonPart, mid, ...chunks]), triangles, meshes: count };
}

export async function saveModel(file) {
  if (!file) throw bad('Choose a 3D file.');
  const { data, triangles, meshes } = cleanModel(file.buffer);
  const folder = path.join(config.uploadDir, 'models');
  const name = `${token(12)}.glb`;
  await fs.mkdir(folder, { recursive: true });
  await fs.writeFile(path.join(folder, name), data);
  return { url: `/uploads/models/${name}`, size: data.length, triangles, meshes };
}

export const modelExists = async (url) =>
  MODEL_URL.test(url) && !!(await fs.stat(path.join(config.uploadDir, url.slice('/uploads/'.length))).catch(() => null));
