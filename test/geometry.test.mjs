import test from "node:test";
import assert from "node:assert/strict";
import { deflateSync } from "node:zlib";
import { decodePng, fishAxis } from "../koi-aquarium.mjs";

// Construct tiny PNGs from hand-filtered scanlines, not from the decoder's predictors.
function chunk(type, data) {
  const block = Buffer.alloc(data.length + 12);
  block.writeUInt32BE(data.length);
  block.write(type, 4, "ascii");
  data.copy(block, 8);
  let crc = 0xffffffff;
  for (const byte of block.subarray(4, -4)) {
    crc ^= byte;
    for (let bit = 0; bit < 8; bit++) crc = (crc >>> 1) ^ ((crc & 1) ? 0xedb88320 : 0);
  }
  block.writeUInt32BE(~crc >>> 0, block.length - 4);
  return block;
}

function png(type, rows) {
  const header = Buffer.alloc(13);
  header.writeUInt32BE(2, 0);
  header.writeUInt32BE(rows.length, 4);
  header[8] = 8;
  header[9] = type;
  return Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    chunk("IHDR", header),
    chunk("IDAT", deflateSync(Buffer.from(rows.flat()))),
    chunk("IEND", Buffer.alloc(0)),
  ]);
}

const rgb = [
  [[0, 10, 200, 7, 20, 180, 4], [0, 40, 100, 6, 51, 87, 9]],
  [[1, 10, 200, 7, 10, 236, 253], [1, 40, 100, 6, 11, 243, 3]],
  [[2, 10, 200, 7, 20, 180, 4], [2, 30, 156, 255, 31, 163, 5]],
  [[3, 10, 200, 7, 15, 80, 1], [3, 35, 0, 3, 21, 203, 4]],
  [[4, 10, 200, 7, 10, 236, 253], [4, 30, 156, 255, 11, 243, 5]],
];

for (const [filter, rows] of rgb.entries()) {
  test(`decodePng restores 8-bit RGB pixels using filter ${filter}`, () => {
    const image = decodePng(png(2, rows));
    assert.deepEqual([image.width, image.height], [2, 2]);
    assert.deepEqual(image.at(0, 0), [10, 200, 7, 255]);
    assert.deepEqual(image.at(1, 0), [20, 180, 4, 255]);
    assert.deepEqual(image.at(0, 1), [40, 100, 6, 255]);
    assert.deepEqual(image.at(1, 1), [51, 87, 9, 255]);
  });
}

test("decodePng applies Sub at a four-byte stride and preserves alpha", () => {
  const image = decodePng(png(6, [[1, 20, 30, 40, 0, 240, 1, 2, 128]]));
  assert.deepEqual(image.at(0, 0), [20, 30, 40, 0]);
  assert.deepEqual(image.at(1, 0), [4, 31, 42, 128]);
});

test("fishAxis points away from the wide tail after reflection or rotation", () => {
  for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
    const body = Array.from({ length: 11 }, (_, i) => ({ x: i * dx, y: i * dy }));
    const tail = [-2, -1, 1, 2].map((i) => ({ x: -i * dy, y: i * dx }));
    const { ux, uy } = fishAxis([...body, ...tail]);
    assert.ok(ux * dx + uy * dy > 0.999, `expected direction (${dx}, ${dy})`);
  }
});
