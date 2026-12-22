// The probe's questions about digests, base64 and gzip. Bytes travel as hexadecimal.
import { createHash, createHmac } from "node:crypto";
import { deflateRawSync, gunzipSync, gzipSync, constants } from "node:zlib";

export function askCodec({ ask, pick, below, some }) {
  const bytes = (length) => Buffer.from(Array.from({ length }, () => below(256)));
  const hex = (data) => data.toString("hex");

  for (let length = 0; length < 300; length++) {
    const data = bytes(length);
    ask("sha256", [hex(data)], () => createHash("sha256").update(data).digest("hex"));
    ask("sha512", [hex(data)], () => createHash("sha512").update(data).digest("hex"));
    const key = bytes(below(140));
    ask("hmac", [hex(key), hex(data)], () => createHmac("sha256", key).update(data).digest("hex"));
    ask("base64", [hex(data)], () => [data.toString("base64"), data.toString("base64url")]);
  }
  for (let i = 0; i < 4000; i++) {
    const text = some(10, () => pick(["A", "b", "9", "+", "/", "-", "_", "Zm9v", "\n", " ", "é", ".", "=", "=="]));
    ask("base64-read", [text], () => hex(Buffer.from(text, "base64")));
  }

  // What gunzip says: the bytes' digest, or zlib's message.
  const unpacked = (packed) => {
    try {
      const data = gunzipSync(packed);
      return [data.length, createHash("sha256").update(data).digest("hex")];
    } catch (error) {
      return error.message;
    }
  };
  const content = () => pick([
    () => bytes(below(400)),
    () => Buffer.from(some(400, () => pick(["the ", "gate ", "reads ", "a", "\n"]))),
    () => Buffer.alloc(below(200_000), "abcd"),
    () => Buffer.concat(Array.from({ length: below(40) }, () => pick([bytes(50), Buffer.alloc(3000, "x")]))),
  ])();
  const strategies = [constants.Z_DEFAULT_STRATEGY, constants.Z_HUFFMAN_ONLY, constants.Z_RLE, constants.Z_FIXED];
  const packed = () => {
    const one = gzipSync(content(), { level: below(10), strategy: pick(strategies), memLevel: 1 + below(9) });
    if (below(6) > 0) return one;
    // A header with every optional field.
    const body = content();
    const raw = deflateRawSync(body);
    const crc = gzipSync(body).subarray(-8);
    const head = Buffer.concat([Buffer.from([0x1f, 0x8b, 8, 0x1c, 0, 0, 0, 0, 0, 3, 2, 0, 7, 7]), Buffer.from("name\0comment\0")]);
    return Buffer.concat([head, raw, crc]);
  };
  for (let i = 0; i < 1500; i++) {
    let data = packed();
    if (below(5) === 0) data = Buffer.concat([data, pick([packed(), Buffer.alloc(9), Buffer.from("x"), Buffer.from([0x1f]), Buffer.from([0, 1])])]);
    if (below(5) === 0) data = data.subarray(0, below(data.length + 1));
    ask("gunzip", [hex(data)], () => unpacked(data));
    // One flipped bit: mostly in the codes at the start, where each kind of damage shows.
    for (let change = 0; change < 6; change++) {
      if (data.length === 0 || data.length > 5000) break;
      const damaged = Buffer.from(data);
      const at = below(3) === 0 ? below(damaged.length) : below(Math.min(damaged.length, 90));
      damaged[at] ^= 1 << below(8);
      ask("gunzip", [hex(damaged)], () => unpacked(damaged));
    }
  }
  for (let i = 0; i < 6000; i++) {
    const data = Buffer.concat([Buffer.from([0x1f, 0x8b, 8, 0, 0, 0, 0, 0, 0, 3]), bytes(1 + below(60))]);
    ask("gunzip", [hex(data)], () => unpacked(data));
  }
}
