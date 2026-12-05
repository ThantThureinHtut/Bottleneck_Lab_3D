export function triangleGlb() {
  const positions = Buffer.alloc(36);
  [-0.1, 0, 0, 0.1, 0, 0, 0, 0.15, 0].forEach((value, index) => positions.writeFloatLE(value, index * 4));
  const descriptor = JSON.stringify({
    asset: { version: "2.0" }, scene: 0, scenes: [{ nodes: [0] }], nodes: [{ mesh: 0 }],
    meshes: [{ primitives: [{ attributes: { POSITION: 0 } }] }], buffers: [{ byteLength: positions.length }],
    bufferViews: [{ buffer: 0, byteLength: positions.length }],
    accessors: [{ bufferView: 0, componentType: 5126, count: 3, type: "VEC3", min: [-0.1, 0, 0], max: [0.1, 0.15, 0] }],
  });
  const json = Buffer.from(descriptor.padEnd(Math.ceil(descriptor.length / 4) * 4, " "));
  const header = Buffer.alloc(20);
  header.write("glTF");
  header.writeUInt32LE(2, 4);
  header.writeUInt32LE(header.length + json.length + 8 + positions.length, 8);
  header.writeUInt32LE(json.length, 12);
  header.write("JSON", 16);
  const bin = Buffer.alloc(8);
  bin.writeUInt32LE(positions.length);
  bin.write("BIN", 4);
  return Buffer.concat([header, json, bin, positions]);
}
