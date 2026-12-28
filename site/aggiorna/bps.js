// Applica una patch BPS (formato di Flips / beat) interamente nel browser.

let crcTable = null;
export function crc32(bytes) {
  if (!crcTable) {
    crcTable = new Uint32Array(256);
    for (let n = 0; n < 256; n++) {
      let c = n;
      for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
      crcTable[n] = c >>> 0;
    }
  }
  let crc = 0xffffffff;
  for (let i = 0; i < bytes.length; i++) crc = crcTable[(crc ^ bytes[i]) & 0xff] ^ (crc >>> 8);
  return (crc ^ 0xffffffff) >>> 0;
}

export class BpsError extends Error {}

export function applyBps(source, patch) {
  if (patch.length < 19 || String.fromCharCode(patch[0], patch[1], patch[2], patch[3]) !== "BPS1") {
    throw new BpsError("patch non valida");
  }
  const view = new DataView(patch.buffer, patch.byteOffset, patch.byteLength);
  const end = patch.length - 12;
  const sourceCrc = view.getUint32(end, true);
  const targetCrc = view.getUint32(end + 4, true);
  const patchCrc = view.getUint32(end + 8, true);
  if (crc32(patch.subarray(0, patch.length - 4)) !== patchCrc) throw new BpsError("patch danneggiata durante il download");

  let pos = 4;
  const varint = () => {
    let data = 0;
    let shift = 1;
    for (;;) {
      const x = patch[pos++];
      data += (x & 0x7f) * shift;
      if (x & 0x80) return data;
      shift *= 128;
      data += shift;
    }
  };

  const sourceSize = varint();
  const targetSize = varint();
  const metadataSize = varint();
  pos += metadataSize; // metadati, non usati

  if (source.length !== sourceSize || crc32(source) !== sourceCrc) throw new BpsError("la ROM di partenza non è quella attesa");

  const target = new Uint8Array(targetSize);
  let out = 0;
  let srcRel = 0;
  let tgtRel = 0;
  while (pos < end) {
    const data = varint();
    const command = data % 4;
    let length = Math.floor(data / 4) + 1;
    if (out + length > targetSize) throw new BpsError("patch incoerente");
    if (command === 0) {
      target.set(source.subarray(out, out + length), out);
      out += length;
    } else if (command === 1) {
      target.set(patch.subarray(pos, pos + length), out);
      pos += length;
      out += length;
    } else {
      const d = varint();
      const offset = (d % 2 ? -1 : 1) * Math.floor(d / 2);
      if (command === 2) {
        srcRel += offset;
        if (srcRel < 0 || srcRel + length > sourceSize) throw new BpsError("patch incoerente");
        target.set(source.subarray(srcRel, srcRel + length), out);
        srcRel += length;
        out += length;
      } else {
        tgtRel += offset;
        if (tgtRel < 0 || tgtRel >= out) throw new BpsError("patch incoerente");
        // le zone possono sovrapporsi: copia un byte alla volta
        while (length--) target[out++] = target[tgtRel++];
      }
    }
  }
  if (out !== targetSize || crc32(target) !== targetCrc) throw new BpsError("il risultato non supera il controllo");
  return target;
}
