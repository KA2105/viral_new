import fs from 'fs';

// Read only MP4/QuickTime atom headers and mvhd; never load the whole video.
export async function readVideoDuration(filename: string): Promise<number> {
  const file = await fs.promises.open(filename, 'r');
  try {
    const { size } = await file.stat();
    let visited = 0;
    async function atom(offset: number, end: number) {
      if (++visited > 10000 || offset + 8 > end) throw new Error('invalid-video');
      const header = Buffer.alloc(16);
      const read = await file.read(header, 0, Math.min(16, end - offset), offset);
      if (read.bytesRead < 8) throw new Error('invalid-video');
      const shortSize = header.readUInt32BE(0);
      const length = shortSize === 0 ? end - offset : shortSize === 1 ? Number(header.readBigUInt64BE(8)) : shortSize;
      const headerSize = shortSize === 1 ? 16 : 8;
      if (!Number.isSafeInteger(length) || length < headerSize || offset + length > end) throw new Error('invalid-video');
      return { type: header.toString('ascii', 4, 8), length, start: offset + headerSize, end: offset + length };
    }
    for (let offset = 0; offset < size;) {
      const box = await atom(offset, size);
      if (box.type === 'moov') {
        for (let child = box.start; child < box.end;) {
          const item = await atom(child, box.end);
          if (item.type === 'mvhd') {
            const data = Buffer.alloc(32);
            const read = await file.read(data, 0, Math.min(32, item.end - item.start), item.start);
            const version = data[0];
            if ((version !== 0 && version !== 1) || read.bytesRead < (version === 1 ? 32 : 20)) throw new Error('invalid-video');
            const timescale = data.readUInt32BE(version === 1 ? 20 : 12);
            const duration = version === 1 ? Number(data.readBigUInt64BE(24)) : data.readUInt32BE(16);
            const seconds = duration / timescale;
            if (!timescale || !Number.isFinite(seconds) || seconds <= 0 || seconds > 7 * 86400) throw new Error('invalid-video');
            return seconds;
          }
          child = item.end;
        }
      }
      offset = box.end;
    }
    throw new Error('unsupported-video');
  } finally { await file.close(); }
}
