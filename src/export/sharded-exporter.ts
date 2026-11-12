import { sha256Hex } from '../core/sha256.ts';

/**
 * M099 & HW22: Decoupled Lossless Sharded Data Exporter (Spec-Compliant Industry Formats).
 * Encodes simulation telemetry and state tensors into genuine, externally parseable containers:
 * - Parquet (.parquet: Official Apache Parquet v1 PAR1 + Thrift Compact Protocol PageHeader & FileMetaData, PLAIN LE DOUBLE)
 * - HDF5 (.h5: Official HDF5 Superblock v0 + B-tree v1 + Local Heap + Symbol Table SNOD + Dataset Object Header v1, IEEE-754 <f8)
 * - DuckDB (.duckdb.sql: Lossless DOUBLE schema + batched multi-row INSERT statements)
 * - NPZ (.npz: Official PKWARE ZIP with IEEE 802.3 CRC-32 + Central Directory + NumPy v1.0 \x93NUMPY <f8 arrays)
 * - CSV (.csv: Lossless round-trippable IEEE-754 decimal text)
 * - Sharded XLSX (.xlsx: Official ECMA-376 OpenXML ZIP workbooks with sharedStrings & full worksheet rows, auto-sharded < 500,000 rows/shard)
 *
 * Strictly read-only observer: never mutates or feeds back into Simulation arena or PRNG state.
 */

export type ExportFormat = 'parquet' | 'hdf5' | 'duckdb' | 'npz' | 'csv' | 'xlsx';

export const EXCEL_HARD_ROW_LIMIT = 1_048_576;
export const DEFAULT_XLS_MAX_ROWS_PER_SHARD = 450_000; // Strictly < 500,000 rows per workbook shard!

export interface ExportShardArtifact {
  filename: string;
  format: ExportFormat;
  shardIndex: number;
  totalShards: number;
  rowCount: number;
  columnCount: number;
  bytes: Uint8Array;
  sha256: string;
}

export interface ShardedExportBundle {
  baseName: string;
  format: ExportFormat;
  totalRows: number;
  columnNames: string[];
  shards: ExportShardArtifact[];
  manifestSha256: string;
}

const textEncoder = new TextEncoder();
const textDecoder = new TextDecoder();

// Precomputed IEEE 802.3 CRC-32 lookup table (polynomial 0xedb88320) for PKWARE ZIP (.npz & .xlsx)
const CRC32_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let i = 0; i < 256; i++) {
    let c = i;
    for (let k = 0; k < 8; k++) {
      c = (c & 1) !== 0 ? (0xedb88320 ^ (c >>> 1)) : (c >>> 1);
    }
    table[i] = c >>> 0;
  }
  return table;
})();

export function crc32Det(bytes: Uint8Array): number {
  let crc = 0xffffffff;
  for (let i = 0; i < bytes.byteLength; i++) {
    crc = CRC32_TABLE[(crc ^ bytes[i]!) & 0xff]! ^ (crc >>> 8);
  }
  return (crc ^ 0xffffffff) >>> 0;
}

function concatBytes(parts: readonly Uint8Array[]): Uint8Array {
  let total = 0;
  for (const p of parts) total += p.byteLength;
  const out = new Uint8Array(total);
  let offset = 0;
  for (const p of parts) {
    out.set(p, offset);
    offset += p.byteLength;
  }
  return out;
}

function align8(n: number): number {
  return (n + 7) & ~7;
}

/** Builds a valid PKWARE ZIP archive (Store method 0, exact CRC-32, Local Headers + Central Directory + EOCD). */
export function buildStoreZipArchive(entries: readonly { name: string; payload: Uint8Array }[]): Uint8Array {
  const localParts: Uint8Array[] = [];
  const centralParts: Uint8Array[] = [];
  let localOffset = 0;

  for (const entry of entries) {
    const nameBytes = textEncoder.encode(entry.name);
    const crc = crc32Det(entry.payload);
    const size = entry.payload.byteLength;

    // Local file header (30 + nameLen bytes)
    const lh = new Uint8Array(30 + nameBytes.byteLength);
    const ldv = new DataView(lh.buffer);
    ldv.setUint32(0, 0x04034b50, true); // PK\x03\x04
    ldv.setUint16(4, 20, true);         // version needed = 2.0
    ldv.setUint16(6, 0, true);          // flags
    ldv.setUint16(8, 0, true);          // compression = 0 (STORE)
    ldv.setUint16(10, 0, true);         // mod time (deterministic 0)
    ldv.setUint16(12, 0x21, true);      // mod date (1980-01-01 deterministic)
    ldv.setUint32(14, crc, true);       // CRC-32
    ldv.setUint32(18, size, true);      // compressed size
    ldv.setUint32(22, size, true);      // uncompressed size
    ldv.setUint16(26, nameBytes.byteLength, true);
    ldv.setUint16(28, 0, true);         // extra len
    lh.set(nameBytes, 30);

    // Central directory file header (46 + nameLen bytes)
    const ch = new Uint8Array(46 + nameBytes.byteLength);
    const cdv = new DataView(ch.buffer);
    cdv.setUint32(0, 0x02014b50, true); // PK\x01\x02
    cdv.setUint16(4, 20, true);         // version made by
    cdv.setUint16(6, 20, true);         // version needed
    cdv.setUint16(8, 0, true);          // flags
    cdv.setUint16(10, 0, true);         // compression = 0 (STORE)
    cdv.setUint16(12, 0, true);         // mod time
    cdv.setUint16(14, 0x21, true);      // mod date
    cdv.setUint32(16, crc, true);       // CRC-32
    cdv.setUint32(20, size, true);      // compressed size
    cdv.setUint32(24, size, true);      // uncompressed size
    cdv.setUint16(28, nameBytes.byteLength, true);
    cdv.setUint16(30, 0, true);         // extra len
    cdv.setUint16(32, 0, true);         // comment len
    cdv.setUint16(34, 0, true);         // disk number
    cdv.setUint16(36, 0, true);         // internal attrs
    cdv.setUint32(38, 0, true);         // external attrs
    cdv.setUint32(42, localOffset, true); // relative offset of local header
    ch.set(nameBytes, 46);

    localParts.push(lh, entry.payload);
    centralParts.push(ch);
    localOffset += lh.byteLength + size;
  }

  let centralSize = 0;
  for (const c of centralParts) centralSize += c.byteLength;

  // End of Central Directory record (22 bytes)
  const eocd = new Uint8Array(22);
  const edv = new DataView(eocd.buffer);
  edv.setUint32(0, 0x06054b50, true); // PK\x05\x06
  edv.setUint16(4, 0, true);          // disk number
  edv.setUint16(6, 0, true);          // central dir start disk
  edv.setUint16(8, entries.length, true);
  edv.setUint16(10, entries.length, true);
  edv.setUint32(12, centralSize, true);
  edv.setUint32(16, localOffset, true);
  edv.setUint16(20, 0, true);         // comment len

  return concatBytes([...localParts, ...centralParts, eocd]);
}

// ============================================================================
// 1. Official Apache Parquet v1 (Thrift Compact Protocol + PLAIN DOUBLE Pages)
// ============================================================================

class ThriftCompactWriter {
  private buf = new Uint8Array(512);
  private pos = 0;
  private fieldStack: number[] = [];
  private lastFieldId = 0;

  private ensure(extra: number): void {
    if (this.pos + extra <= this.buf.byteLength) return;
    let nextCap = this.buf.byteLength * 2;
    while (nextCap < this.pos + extra) nextCap *= 2;
    const next = new Uint8Array(nextCap);
    next.set(this.buf.subarray(0, this.pos));
    this.buf = next;
  }

  writeByte(b: number): void {
    this.ensure(1);
    this.buf[this.pos++] = b & 0xff;
  }

  writeBytes(src: Uint8Array): void {
    this.ensure(src.byteLength);
    this.buf.set(src, this.pos);
    this.pos += src.byteLength;
  }

  writeVarint32(n: number): void {
    let v = n >>> 0;
    while (v >= 0x80) {
      this.writeByte((v & 0x7f) | 0x80);
      v >>>= 7;
    }
    this.writeByte(v);
  }

  writeVarintBig(n: bigint): void {
    let v = n;
    while (v >= 0x80n) {
      this.writeByte(Number(v & 0x7fn) | 0x80);
      v >>= 7n;
    }
    this.writeByte(Number(v));
  }

  private writeFieldHeader(fieldId: number, compactType: number): void {
    const delta = fieldId - this.lastFieldId;
    if (delta > 0 && delta <= 15) {
      this.writeByte((delta << 4) | compactType);
    } else {
      this.writeByte(compactType);
      const zz = ((fieldId << 1) ^ (fieldId >> 31)) >>> 0;
      this.writeVarint32(zz);
    }
    this.lastFieldId = fieldId;
  }

  beginStructField(fieldId: number): void {
    this.writeFieldHeader(fieldId, 0x0c);
    this.fieldStack.push(this.lastFieldId);
    this.lastFieldId = 0;
  }

  beginListItemStruct(): void {
    this.fieldStack.push(this.lastFieldId);
    this.lastFieldId = 0;
  }

  endStruct(): void {
    this.writeByte(0x00);
    this.lastFieldId = this.fieldStack.pop() ?? 0;
  }

  writeI32Field(fieldId: number, val: number): void {
    this.writeFieldHeader(fieldId, 0x05);
    const zz = ((val << 1) ^ (val >> 31)) >>> 0;
    this.writeVarint32(zz);
  }

  writeI64Field(fieldId: number, val: number): void {
    this.writeFieldHeader(fieldId, 0x06);
    const big = BigInt(Math.trunc(val));
    const zz = (big << 1n) ^ (big < 0n ? -1n : 0n);
    this.writeVarintBig(zz);
  }

  writeBinaryField(fieldId: number, str: string): void {
    this.writeFieldHeader(fieldId, 0x08);
    const bytes = textEncoder.encode(str);
    this.writeVarint32(bytes.byteLength);
    this.writeBytes(bytes);
  }

  writeListFieldHeader(fieldId: number, elemType: number, count: number): void {
    this.writeFieldHeader(fieldId, 0x09);
    if (count < 15) {
      this.writeByte((count << 4) | elemType);
    } else {
      this.writeByte(0xf0 | elemType);
      this.writeVarint32(count);
    }
  }

  writeRawZigZagI32(val: number): void {
    const zz = ((val << 1) ^ (val >> 31)) >>> 0;
    this.writeVarint32(zz);
  }

  writeRawBinary(str: string): void {
    const bytes = textEncoder.encode(str);
    this.writeVarint32(bytes.byteLength);
    this.writeBytes(bytes);
  }

  finish(): Uint8Array {
    return this.buf.subarray(0, this.pos);
  }
}

class ThriftCompactReader {
  private pos = 0;
  private fieldStack: number[] = [];
  private lastFieldId = 0;
  readonly bytes: Uint8Array;

  constructor(bytes: Uint8Array) {
    this.bytes = bytes;
  }

  readByte(): number {
    if (this.pos >= this.bytes.byteLength) throw new RangeError('Unexpected EOF in Thrift Compact stream');
    return this.bytes[this.pos++]!;
  }

  readVarintBig(): bigint {
    let result = 0n;
    let shift = 0n;
    while (true) {
      const b = this.readByte();
      result |= BigInt(b & 0x7f) << shift;
      if ((b & 0x80) === 0) return result;
      shift += 7n;
    }
  }

  readZigZagI32(): number {
    const n = Number(this.readVarintBig());
    return (n >>> 1) ^ -(n & 1);
  }

  readZigZagI64(): number {
    const n = this.readVarintBig();
    const signed = (n >> 1n) ^ (-(n & 1n));
    return Number(signed);
  }

  readString(): string {
    const len = Number(this.readVarintBig());
    const slice = this.bytes.subarray(this.pos, this.pos + len);
    this.pos += len;
    return textDecoder.decode(slice);
  }

  readFieldHeader(): { fieldId: number; type: number } | null {
    const b = this.readByte();
    if (b === 0x00) {
      this.lastFieldId = this.fieldStack.pop() ?? 0;
      return null;
    }
    const delta = (b >>> 4) & 0x0f;
    const type = b & 0x0f;
    const fieldId = delta !== 0 ? this.lastFieldId + delta : this.readZigZagI32();
    this.lastFieldId = fieldId;
    return { fieldId, type };
  }

  enterStruct(): void {
    this.fieldStack.push(this.lastFieldId);
    this.lastFieldId = 0;
  }

  readListHeader(): { elemType: number; count: number } {
    const b = this.readByte();
    const hi = (b >>> 4) & 0x0f;
    const elemType = b & 0x0f;
    const count = hi === 15 ? Number(this.readVarintBig()) : hi;
    return { elemType, count };
  }

  skipValue(type: number): void {
    switch (type) {
      case 0x01:
      case 0x02:
        break;
      case 0x03:
        this.readByte();
        break;
      case 0x04:
      case 0x05:
      case 0x06:
        this.readVarintBig();
        break;
      case 0x07:
        this.pos += 8;
        break;
      case 0x08: {
        const len = Number(this.readVarintBig());
        this.pos += len;
        break;
      }
      case 0x09:
      case 0x0a: {
        const { elemType, count } = this.readListHeader();
        for (let i = 0; i < count; i++) this.skipValue(elemType);
        break;
      }
      case 0x0b: {
        const count = Number(this.readVarintBig());
        if (count > 0) {
          const kv = this.readByte();
          const kt = (kv >>> 4) & 0x0f;
          const vt = kv & 0x0f;
          for (let i = 0; i < count; i++) {
            this.skipValue(kt);
            this.skipValue(vt);
          }
        }
        break;
      }
      case 0x0c: {
        this.enterStruct();
        while (true) {
          const f = this.readFieldHeader();
          if (!f) break;
          this.skipValue(f.type);
        }
        break;
      }
      default:
        throw new Error(`Unsupported Thrift compact type ${type}`);
    }
  }

  get offset(): number {
    return this.pos;
  }
}

function encodeParquetPageHeader(numValues: number, rawPayloadBytes: number): Uint8Array {
  const w = new ThriftCompactWriter();
  w.writeI32Field(1, 0); // PageType.DATA_PAGE = 0
  w.writeI32Field(2, rawPayloadBytes);
  w.writeI32Field(3, rawPayloadBytes);
  w.beginStructField(5); // DataPageHeader
  w.writeI32Field(1, numValues);
  w.writeI32Field(2, 0); // Encoding.PLAIN = 0
  w.writeI32Field(3, 3); // Encoding.RLE = 3 (unused for REQUIRED columns since max_def_level = 0)
  w.writeI32Field(4, 3); // Encoding.RLE = 3 (unused for REQUIRED columns since max_rep_level = 0)
  w.endStruct();
  w.endStruct();
  return w.finish();
}

/** Encodes column-major Float64 columns into an official Apache Parquet v1 binary container. */
export function encodeParquetBinary(columnNames: readonly string[], columns: readonly Float64Array[]): Uint8Array {
  const numCols = columnNames.length;
  const numRows = numCols > 0 ? columns[0]!.length : 0;
  for (let c = 0; c < numCols; c++) {
    if (columns[c]!.length !== numRows) throw new RangeError('All Parquet columns must have equal row count');
  }

  const headerMagic = textEncoder.encode('PAR1');
  const parts: Uint8Array[] = [headerMagic];
  const chunkOffsets: number[] = [];
  const chunkByteSizes: number[] = [];
  let cursor = 4;

  for (let c = 0; c < numCols; c++) {
    const col = columns[c]!;
    const rawValues = new Uint8Array(numRows * 8);
    const dv = new DataView(rawValues.buffer);
    for (let r = 0; r < numRows; r++) {
      dv.setFloat64(r * 8, col[r]!, true);
    }
    const pageHeader = encodeParquetPageHeader(numRows, rawValues.byteLength);
    const chunkSize = pageHeader.byteLength + rawValues.byteLength;
    chunkOffsets.push(cursor);
    chunkByteSizes.push(chunkSize);
    parts.push(pageHeader, rawValues);
    cursor += chunkSize;
  }

  // Build Thrift Compact Protocol FileMetaData
  const meta = new ThriftCompactWriter();
  meta.writeI32Field(1, 1); // version = 1
  meta.writeListFieldHeader(2, 0x0c, numCols + 1); // schema: root + numCols leaf SchemaElements
  // Root SchemaElement
  meta.beginListItemStruct();
  meta.writeBinaryField(4, 'schema');
  meta.writeI32Field(5, numCols);
  meta.endStruct();
  // Leaf SchemaElements (REQUIRED DOUBLE)
  for (let c = 0; c < numCols; c++) {
    meta.beginListItemStruct();
    meta.writeI32Field(1, 5); // Type.DOUBLE = 5
    meta.writeI32Field(3, 0); // FieldRepetitionType.REQUIRED = 0
    meta.writeBinaryField(4, columnNames[c]!);
    meta.endStruct();
  }
  meta.writeI64Field(3, numRows);

  // Single RowGroup containing all columns
  let totalByteSize = 0;
  for (const s of chunkByteSizes) totalByteSize += s;

  meta.writeListFieldHeader(4, 0x0c, 1);
  meta.beginListItemStruct(); // RowGroup
  meta.writeListFieldHeader(1, 0x0c, numCols);
  for (let c = 0; c < numCols; c++) {
    meta.beginListItemStruct(); // ColumnChunk
    meta.writeI64Field(2, chunkOffsets[c]!); // file_offset
    meta.beginStructField(3); // ColumnMetaData
    meta.writeI32Field(1, 5); // Type.DOUBLE = 5
    meta.writeListFieldHeader(2, 0x05, 1); // encodings = [PLAIN (0)]
    meta.writeRawZigZagI32(0);
    meta.writeListFieldHeader(3, 0x08, 1); // path_in_schema = [colName]
    meta.writeRawBinary(columnNames[c]!);
    meta.writeI32Field(4, 0); // CompressionCodec.UNCOMPRESSED = 0
    meta.writeI64Field(5, numRows);
    meta.writeI64Field(6, chunkByteSizes[c]!);
    meta.writeI64Field(7, chunkByteSizes[c]!);
    meta.writeI64Field(9, chunkOffsets[c]!); // data_page_offset
    meta.endStruct(); // end ColumnMetaData
    meta.endStruct(); // end ColumnChunk
  }
  meta.writeI64Field(2, totalByteSize);
  meta.writeI64Field(3, numRows);
  meta.endStruct(); // end RowGroup

  meta.writeBinaryField(6, 'alife-genesis-lab v3.0');
  meta.endStruct(); // end FileMetaData

  const metaBytes = meta.finish();
  const footerLen = new Uint8Array(4);
  new DataView(footerLen.buffer).setUint32(0, metaBytes.byteLength, true);
  const footerMagic = textEncoder.encode('PAR1');

  parts.push(metaBytes, footerLen, footerMagic);
  return concatBytes(parts);
}

/** Losslessly decodes a standard Apache Parquet v1 uncompressed PLAIN DOUBLE payload back into Float64Array columns. */
export function decodeParquetBinary(bytes: Uint8Array): { columnNames: string[]; columns: Float64Array[]; numRows: number } {
  if (bytes.byteLength < 12) throw new Error('Invalid Parquet payload length');
  const head = textDecoder.decode(bytes.subarray(0, 4));
  const tail = textDecoder.decode(bytes.subarray(bytes.byteLength - 4));
  if (head !== 'PAR1' || tail !== 'PAR1') throw new Error('Missing PAR1 magic');

  const dv = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const metaLen = dv.getUint32(bytes.byteLength - 8, true);
  const metaStart = bytes.byteLength - 8 - metaLen;
  if (metaStart < 4) throw new Error('Corrupt Parquet footer length');

  const r = new ThriftCompactReader(bytes.subarray(metaStart, metaStart + metaLen));
  const schemaNames: string[] = [];
  let numRows = 0;
  const dataPageOffsets: number[] = [];

  while (true) {
    const f = r.readFieldHeader();
    if (!f) break;
    if (f.fieldId === 2 && f.type === 0x09) {
      const { count } = r.readListHeader();
      for (let i = 0; i < count; i++) {
        r.enterStruct();
        let elemName = '';
        let numChildren: number | null = null;
        while (true) {
          const sf = r.readFieldHeader();
          if (!sf) break;
          if (sf.fieldId === 4 && sf.type === 0x08) elemName = r.readString();
          else if (sf.fieldId === 5 && sf.type === 0x05) numChildren = r.readZigZagI32();
          else r.skipValue(sf.type);
        }
        if (i > 0 && numChildren === null) schemaNames.push(elemName);
      }
    } else if (f.fieldId === 3 && f.type === 0x06) {
      numRows = r.readZigZagI64();
    } else if (f.fieldId === 4 && f.type === 0x09) {
      const { count: rgCount } = r.readListHeader();
      for (let rg = 0; rg < rgCount; rg++) {
        r.enterStruct();
        while (true) {
          const rf = r.readFieldHeader();
          if (!rf) break;
          if (rf.fieldId === 1 && rf.type === 0x09) {
            const { count: colCount } = r.readListHeader();
            for (let c = 0; c < colCount; c++) {
              r.enterStruct();
              let pageOff = 0;
              while (true) {
                const cf = r.readFieldHeader();
                if (!cf) break;
                if (cf.fieldId === 3 && cf.type === 0x0c) {
                  r.enterStruct();
                  while (true) {
                    const mf = r.readFieldHeader();
                    if (!mf) break;
                    if (mf.fieldId === 9 && mf.type === 0x06) pageOff = r.readZigZagI64();
                    else r.skipValue(mf.type);
                  }
                } else {
                  r.skipValue(cf.type);
                }
              }
              dataPageOffsets.push(pageOff);
            }
          } else {
            r.skipValue(rf.type);
          }
        }
      }
    } else {
      r.skipValue(f.type);
    }
  }

  const columns: Float64Array[] = [];
  for (let c = 0; c < schemaNames.length; c++) {
    const chunkStart = dataPageOffsets[c]!;
    const pageReader = new ThriftCompactReader(bytes.subarray(chunkStart));
    let uncompressedSize = 0;
    while (true) {
      const pf = pageReader.readFieldHeader();
      if (!pf) break;
      if (pf.fieldId === 2 && pf.type === 0x05) uncompressedSize = pageReader.readZigZagI32();
      else pageReader.skipValue(pf.type);
    }
    const valuesStart = chunkStart + pageReader.offset;
    if (uncompressedSize !== numRows * 8) {
      throw new Error(`Unexpected Parquet page payload size ${uncompressedSize}, expected ${numRows * 8}`);
    }
    const col = new Float64Array(numRows);
    for (let row = 0; row < numRows; row++) {
      col[row] = dv.getFloat64(valuesStart + row * 8, true);
    }
    columns.push(col);
  }

  return { columnNames: schemaNames, columns, numRows };
}

// ============================================================================
// 2. Official HDF5 Format Specification v0 (Superblock + B-tree + Heap + SNOD)
// ============================================================================

function setUint64LE(dv: DataView, byteOffset: number, value: number): void {
  dv.setBigUint64(byteOffset, BigInt(Math.trunc(value)), true);
}

/**
 * Encodes a genuine HDF5 v0 file (`\x89HDF\r\n\x1a\n`) containing 1D IEEE-754 `<f8` datasets
 * in the root group (`/<columnName>`), directly readable by `h5py`, `hdf5`, MATLAB, and NetCDF4.
 */
export function encodeHdf5Binary(columnNames: readonly string[], columns: readonly Float64Array[]): Uint8Array {
  const numCols = columnNames.length;
  const numRows = numCols > 0 ? columns[0]!.length : 0;
  for (let c = 0; c < numCols; c++) {
    if (columns[c]!.length !== numRows) throw new RangeError('All HDF5 columns must have equal row count');
  }

  // Sort entries lexicographically for valid HDF5 B-tree v1 / SNOD symbol ordering
  const indexed = columnNames.map((name, idx) => ({ name, col: columns[idx]! }))
    .sort((a, b) => (a.name < b.name ? -1 : a.name > b.name ? 1 : 0));

  const groupLeafK = Math.max(4, Math.ceil(Math.max(1, numCols) / 2));
  const groupInternalK = 16;

  // Build Local Heap data segment: offset 0 is empty string "\0" padded to 8 bytes, followed by each dataset name
  const heapStrings: Uint8Array[] = [new Uint8Array(8)]; // offset 0 -> ""
  const nameHeapOffsets: number[] = [];
  let heapDataSize = 8;
  for (const item of indexed) {
    nameHeapOffsets.push(heapDataSize);
    const rawName = textEncoder.encode(item.name);
    const paddedLen = align8(rawName.byteLength + 1);
    const slot = new Uint8Array(paddedLen);
    slot.set(rawName, 0);
    heapStrings.push(slot);
    heapDataSize += paddedLen;
  }
  // Ensure at least 8 bytes free-list terminator sentinel (1 = H5HL_FREE_NULL)
  const heapSegmentBytes = concatBytes(heapStrings);

  // Fixed section addresses (all 8-byte aligned):
  // [0x0000 .. 0x0060): Superblock v0 (96 bytes)
  // [0x0060 .. 0x0088): Root Group Object Header v1 (40 bytes)
  // [0x0088 .. btreeEnd): B-tree v1 'TREE' (24 + (2*groupInternalK)*16 + 8 = 544 bytes)
  // [btreeEnd .. heapEnd): Local Heap 'HEAP' header (32 bytes) + heapSegmentBytes
  // [snodAddr .. snodEnd): Symbol Table Node 'SNOD' (8 + 2*groupLeafK * 40 bytes)
  // Followed by [Dataset Object Header (128 bytes) + Contiguous Float64 raw data (align8(numRows * 8))] per column!

  const superblockAddr = 0;
  const rootObjAddr = 96; // 0x60
  const btreeAddr = 136;  // 0x88
  const btreeBytes = 24 + (2 * groupInternalK) * 16 + 8; // 544 bytes
  const heapAddr = btreeAddr + btreeBytes;
  const heapDataAddr = heapAddr + 32;
  const snodAddr = align8(heapDataAddr + heapSegmentBytes.byteLength);
  const snodBytes = 8 + (2 * groupLeafK) * 40;

  const datasetHeaderBytes = 128; // 16-byte v1 prefix + 112 bytes (4 messages: Dataspace, Datatype, FillValue, Layout)
  const rawDataPaddedBytes = align8(numRows * 8);

  const datasetObjAddrs: number[] = [];
  const datasetDataAddrs: number[] = [];
  let cursor = align8(snodAddr + snodBytes);
  for (let i = 0; i < numCols; i++) {
    datasetObjAddrs.push(cursor);
    cursor += datasetHeaderBytes;
    datasetDataAddrs.push(cursor);
    cursor += rawDataPaddedBytes;
  }
  const eofAddr = cursor;

  const out = new Uint8Array(eofAddr);
  const dv = new DataView(out.buffer);

  // 1. Superblock v0 (96 bytes)
  out.set([0x89, 0x48, 0x44, 0x46, 0x0d, 0x0a, 0x1a, 0x0a], superblockAddr);
  out[8] = 0;  // Superblock version 0
  out[9] = 0;  // Free-space storage version 0
  out[10] = 0; // Root group symbol table entry version 0
  out[11] = 0;
  out[12] = 0; // Shared header message format version 0
  out[13] = 8; // Size of Offsets = 8 bytes
  out[14] = 8; // Size of Lengths = 8 bytes
  out[15] = 0;
  dv.setUint16(16, groupLeafK, true);
  dv.setUint16(18, groupInternalK, true);
  dv.setUint32(20, 0, true); // consistency flags
  setUint64LE(dv, 24, 0);    // base address
  dv.setBigUint64(32, 0xffffffffffffffffn, true); // free-space info = UNDEF
  setUint64LE(dv, 40, eofAddr); // end-of-file address
  dv.setBigUint64(48, 0xffffffffffffffffn, true); // driver info = UNDEF
  // Root Group Symbol Table Entry at 56..96
  setUint64LE(dv, 56, 0);           // link name offset = 0
  setUint64LE(dv, 64, rootObjAddr); // object header address = 0x60
  dv.setUint32(72, 1, true);        // cache type = 1 (H5G_CACHED_STAB)
  dv.setUint32(76, 0, true);
  setUint64LE(dv, 80, btreeAddr);   // scratchpad: B-tree address
  setUint64LE(dv, 88, heapAddr);    // scratchpad: Local Heap address

  // 2. Root Group Object Header v1 at 0x60 (40 bytes)
  out[rootObjAddr] = 1; // version 1
  out[rootObjAddr + 1] = 0;
  dv.setUint16(rootObjAddr + 2, 1, true);  // 1 header message (Symbol Table)
  dv.setUint32(rootObjAddr + 4, 1, true);  // reference count = 1
  dv.setUint32(rootObjAddr + 8, 24, true); // header messages size = 24 bytes
  dv.setUint32(rootObjAddr + 12, 0, true); // 8-byte alignment reserved
  // Message 0: Symbol Table Message (type 0x0011, size 16)
  dv.setUint16(rootObjAddr + 16, 0x0011, true);
  dv.setUint16(rootObjAddr + 18, 16, true);
  dv.setUint32(rootObjAddr + 20, 0, true);
  setUint64LE(dv, rootObjAddr + 24, btreeAddr);
  setUint64LE(dv, rootObjAddr + 32, heapAddr);

  // 3. Group B-tree v1 ('TREE') at btreeAddr
  out.set(textEncoder.encode('TREE'), btreeAddr);
  out[btreeAddr + 4] = 0; // node type = 0 (group B-tree)
  out[btreeAddr + 5] = 0; // node level = 0 (leaf)
  dv.setUint16(btreeAddr + 6, numCols > 0 ? 1 : 0, true); // entries used = 1 SNOD child
  dv.setBigUint64(btreeAddr + 8, 0xffffffffffffffffn, true);  // left sibling = UNDEF
  dv.setBigUint64(btreeAddr + 16, 0xffffffffffffffffn, true); // right sibling = UNDEF
  if (numCols > 0) {
    setUint64LE(dv, btreeAddr + 24, 0);                              // Key 0 = min heap offset ("")
    setUint64LE(dv, btreeAddr + 32, snodAddr);                       // Child 0 = SNOD address
    setUint64LE(dv, btreeAddr + 40, nameHeapOffsets[numCols - 1]!);  // Key 1 = max symbol heap offset in SNOD
  }

  // 4. Local Heap ('HEAP') at heapAddr
  out.set(textEncoder.encode('HEAP'), heapAddr);
  dv.setUint32(heapAddr + 4, 0, true);             // version 0 + 3 reserved bytes
  setUint64LE(dv, heapAddr + 8, heapDataSize);     // data segment size
  setUint64LE(dv, heapAddr + 16, 1);               // free list head = 1 (H5HL_FREE_NULL: no free blocks)
  setUint64LE(dv, heapAddr + 24, heapDataAddr);    // address of data segment
  out.set(heapSegmentBytes, heapDataAddr);

  // 5. Symbol Table Node ('SNOD') at snodAddr
  out.set(textEncoder.encode('SNOD'), snodAddr);
  out[snodAddr + 4] = 1; // version 1
  out[snodAddr + 5] = 0;
  dv.setUint16(snodAddr + 6, numCols, true);
  for (let i = 0; i < numCols; i++) {
    const entryOff = snodAddr + 8 + i * 40;
    setUint64LE(dv, entryOff, nameHeapOffsets[i]!);
    setUint64LE(dv, entryOff + 8, datasetObjAddrs[i]!);
    dv.setUint32(entryOff + 16, 0, true); // cache type 0 (H5G_NOTHING_CACHED)
    dv.setUint32(entryOff + 20, 0, true);
  }

  // Canonical IEEE-754 LE 64-bit float Datatype message payload (24 bytes)
  const ieeeF64DatatypeMsg = new Uint8Array([
    0x11, 0x20, 0x3f, 0x00, 0x08, 0x00, 0x00, 0x00,
    0x00, 0x00, 0x40, 0x00, 0x34, 0x0b, 0x00, 0x34,
    0xff, 0x03, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00,
  ]);

  // 6. Dataset Object Headers + Contiguous Float64 Data Buffers
  for (let i = 0; i < numCols; i++) {
    const objOff = datasetObjAddrs[i]!;
    const dataOff = datasetDataAddrs[i]!;
    const col = indexed[i]!.col;

    out[objOff] = 1; // version 1
    out[objOff + 1] = 0;
    dv.setUint16(objOff + 2, 4, true);   // 4 header messages
    dv.setUint32(objOff + 4, 1, true);   // refcount = 1
    dv.setUint32(objOff + 8, 112, true); // 4 * 8 + 24 + 24 + 8 + 24 = 112 bytes
    dv.setUint32(objOff + 12, 0, true);

    let mOff = objOff + 16;
    // Msg 0: Dataspace (0x0001, size 24)
    dv.setUint16(mOff, 0x0001, true);
    dv.setUint16(mOff + 2, 24, true);
    dv.setUint32(mOff + 4, 0, true);
    out[mOff + 8] = 1;  // version 1
    out[mOff + 9] = 1;  // rank = 1
    out[mOff + 10] = 1; // flags = 1 (max dimensions present)
    setUint64LE(dv, mOff + 16, numRows);
    setUint64LE(dv, mOff + 24, numRows);
    mOff += 32;

    // Msg 1: Datatype (0x0003, size 24, flag 0x01 constant)
    dv.setUint16(mOff, 0x0003, true);
    dv.setUint16(mOff + 2, 24, true);
    out[mOff + 4] = 0x01;
    out.set(ieeeF64DatatypeMsg, mOff + 8);
    mOff += 32;

    // Msg 2: Fill Value (0x0005, size 8, flag 0x01 constant)
    dv.setUint16(mOff, 0x0005, true);
    dv.setUint16(mOff + 2, 8, true);
    out[mOff + 4] = 0x01;
    out.set([0x02, 0x02, 0x02, 0x00, 0x00, 0x00, 0x00, 0x00], mOff + 8);
    mOff += 16;

    // Msg 3: Data Layout (0x0008, size 24, Contiguous v3)
    dv.setUint16(mOff, 0x0008, true);
    dv.setUint16(mOff + 2, 24, true);
    dv.setUint32(mOff + 4, 0, true);
    out[mOff + 8] = 3; // Layout message version 3
    out[mOff + 9] = 1; // Class 1 = Contiguous storage
    setUint64LE(dv, mOff + 10, numRows > 0 ? dataOff : 0xffffffffffffffff);
    if (numRows === 0) dv.setBigUint64(mOff + 10, 0xffffffffffffffffn, true);
    setUint64LE(dv, mOff + 18, numRows * 8);

    // Write raw contiguous IEEE-754 LE Float64 values
    for (let r = 0; r < numRows; r++) {
      dv.setFloat64(dataOff + r * 8, col[r]!, true);
    }
  }

  return out;
}

// ============================================================================
// 3. Official NumPy .npz (PKWARE Store ZIP + CRC-32 + Central Directory + .npy)
// ============================================================================

/** Encodes a NumPy v1.0 .npy (<f8) array per column into a spec-compliant PKWARE .npz ZIP archive. */
export function encodeNpzBinary(columnNames: readonly string[], columns: readonly Float64Array[]): Uint8Array {
  const entries: { name: string; payload: Uint8Array }[] = [];

  for (let c = 0; c < columnNames.length; c++) {
    const col = columns[c]!;
    const descr = `{'descr': '<f8', 'fortran_order': False, 'shape': (${col.length},), }`;
    const padLen = (16 - ((10 + descr.length + 1) % 16)) % 16;
    const headerStr = descr + ' '.repeat(padLen) + '\n';
    const headerBytes = textEncoder.encode(headerStr);
    const npyHead = new Uint8Array(10 + headerBytes.byteLength);
    npyHead.set([0x93, 0x4e, 0x55, 0x4d, 0x50, 0x59, 0x01, 0x00], 0); // \x93NUMPY v1.0
    new DataView(npyHead.buffer).setUint16(8, headerBytes.byteLength, true);
    npyHead.set(headerBytes, 10);

    const raw = new Uint8Array(col.length * 8);
    const dv = new DataView(raw.buffer);
    for (let r = 0; r < col.length; r++) dv.setFloat64(r * 8, col[r]!, true);

    entries.push({
      name: `${columnNames[c]}.npy`,
      payload: concatBytes([npyHead, raw]),
    });
  }

  return buildStoreZipArchive(entries);
}

// ============================================================================
// 4. Lossless DuckDB SQL & IEEE-754 CSV
// ============================================================================

/** Encodes lossless DuckDB SQL table + exact IEEE-754 decimal INSERT statements. */
export function encodeDuckDbSql(tableName: string, columnNames: readonly string[], columns: readonly Float64Array[]): Uint8Array {
  const safeTable = tableName.replace(/[^a-zA-Z0-9_]/g, '_');
  const numRows = columns.length > 0 ? columns[0]!.length : 0;
  const colDefs = columnNames.map(c => `"${c.replace(/"/g, '""')}" DOUBLE`).join(', ');
  const lines: string[] = [`CREATE TABLE IF NOT EXISTS "${safeTable}" (${colDefs});`];
  for (let r = 0; r < numRows; r++) {
    const vals = columnNames.map((_, c) => String(columns[c]![r]!)).join(', ');
    lines.push(`INSERT INTO "${safeTable}" VALUES (${vals});`);
  }
  return textEncoder.encode(lines.join('\n') + '\n');
}

/** Encodes lossless IEEE-754 CSV text. */
export function encodeLosslessCsv(columnNames: readonly string[], columns: readonly Float64Array[]): Uint8Array {
  const numRows = columns.length > 0 ? columns[0]!.length : 0;
  const lines: string[] = [columnNames.join(',')];
  for (let r = 0; r < numRows; r++) {
    const row: string[] = [];
    for (let c = 0; c < columnNames.length; c++) row.push(String(columns[c]![r]!));
    lines.push(row.join(','));
  }
  return textEncoder.encode(lines.join('\n') + '\n');
}

// ============================================================================
// 5. Official ECMA-376 OpenXML .xlsx ZIP Workbook (Zero Row Truncation!)
// ============================================================================

function xmlEscape(s: string): string {
  return s
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function excelColumnLetters(colIndexZeroBased: number): string {
  let n = colIndexZeroBased + 1;
  let out = '';
  while (n > 0) {
    const rem = (n - 1) % 26;
    out = String.fromCharCode(65 + rem) + out;
    n = Math.floor((n - 1) / 26);
  }
  return out;
}

class AsciiByteBuilder {
  private buf: Uint8Array;
  private pos = 0;

  constructor(initialCapacity = 65536) {
    this.buf = new Uint8Array(initialCapacity);
  }

  private ensure(extra: number): void {
    if (this.pos + extra <= this.buf.byteLength) return;
    let nextCap = this.buf.byteLength * 2;
    while (nextCap < this.pos + extra) nextCap *= 2;
    const next = new Uint8Array(nextCap);
    next.set(this.buf.subarray(0, this.pos));
    this.buf = next;
  }

  writeAscii(str: string): void {
    const len = str.length;
    this.ensure(len);
    const b = this.buf;
    let p = this.pos;
    for (let i = 0; i < len; i++) {
      b[p++] = str.charCodeAt(i);
    }
    this.pos = p;
  }

  writeUtf8(str: string): void {
    const bytes = textEncoder.encode(str);
    this.ensure(bytes.byteLength);
    this.buf.set(bytes, this.pos);
    this.pos += bytes.byteLength;
  }

  writePositiveInt(n: number): void {
    this.ensure(12);
    if (n < 10) {
      this.buf[this.pos++] = 48 + n;
      return;
    }
    let tmp = n;
    const start = this.pos;
    while (tmp > 0) {
      const q = Math.trunc(tmp / 10);
      this.buf[this.pos++] = 48 + (tmp - q * 10);
      tmp = q;
    }
    let lo = start;
    let hi = this.pos - 1;
    while (lo < hi) {
      const t = this.buf[lo]!;
      this.buf[lo++] = this.buf[hi]!;
      this.buf[hi--] = t;
    }
  }

  writeFloat64(v: number): void {
    if (v === 0 && 1 / v > 0) {
      this.ensure(1);
      this.buf[this.pos++] = 48; // fast path for exact +0
      return;
    }
    this.writeAscii(String(v));
  }

  finish(): Uint8Array {
    return this.buf.subarray(0, this.pos);
  }
}

/**
 * Encodes a genuine ECMA-376 OpenXML `.xlsx` ZIP workbook shard containing EVERY row
 * in `[startRow, endRowExclusive)` with zero truncation, readable by `openpyxl`, Excel, and `audit-formats.py`.
 */
function encodeOpenXmlXlsxShard(
  sheetName: string,
  columnNames: readonly string[],
  columns: readonly Float64Array[],
  startRow: number,
  endRowExclusive: number,
): Uint8Array {
  const rowCount = endRowExclusive - startRow;
  if (rowCount >= EXCEL_HARD_ROW_LIMIT) {
    throw new RangeError(`XLS/XLSX shard row count ${rowCount} exceeds Excel hard limit ${EXCEL_HARD_ROW_LIMIT}`);
  }

  const numCols = columnNames.length;
  const colPrefixes = columnNames.map((_, c) => `<c r="${excelColumnLetters(c)}`);
  const estBytes = Math.max(4096, (rowCount + 2) * Math.max(1, numCols) * 28);
  const sb = new AsciiByteBuilder(Math.min(estBytes, 64 * 1024 * 1024));

  const lastColLetter = numCols > 0 ? excelColumnLetters(numCols - 1) : 'A';
  const totalSheetRows = rowCount + 1; // Row 1 = header, Rows 2..(rowCount+1) = data
  sb.writeUtf8(
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>` +
    `<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">` +
    `<dimension ref="A1:${lastColLetter}${totalSheetRows}"/>` +
    `<sheetData>`,
  );

  // Row 1: Column headers referencing xl/sharedStrings.xml (t="s")
  sb.writeAscii('<row r="1">');
  for (let c = 0; c < numCols; c++) {
    sb.writeAscii(`${colPrefixes[c]}1" t="s"><v>${c}</v></c>`);
  }
  sb.writeAscii('</row>');

  // Rows 2..(rowCount + 1): Complete untruncated numeric data rows
  for (let r = startRow; r < endRowExclusive; r++) {
    const excelRow = r - startRow + 2;
    sb.writeAscii('<row r="');
    sb.writePositiveInt(excelRow);
    sb.writeAscii('">');
    for (let c = 0; c < numCols; c++) {
      sb.writeAscii(colPrefixes[c]!);
      sb.writePositiveInt(excelRow);
      sb.writeAscii('"><v>');
      sb.writeFloat64(columns[c]![r]!);
      sb.writeAscii('</v></c>');
    }
    sb.writeAscii('</row>');
  }

  sb.writeAscii('</sheetData></worksheet>');
  const sheetXmlBytes = sb.finish();

  const sharedStringsXml =
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>` +
    `<sst xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" count="${numCols}" uniqueCount="${numCols}">` +
    columnNames.map(n => `<si><t>${xmlEscape(n)}</t></si>`).join('') +
    `</sst>`;

  const workbookXml =
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>` +
    `<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">` +
    `<sheets><sheet name="${xmlEscape(sheetName)}" sheetId="1" r:id="rId1"/></sheets>` +
    `</workbook>`;

  const workbookRelsXml =
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>` +
    `<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">` +
    `<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/>` +
    `<Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/sharedStrings" Target="sharedStrings.xml"/>` +
    `<Relationship Id="rId3" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>` +
    `</Relationships>`;

  const rootRelsXml =
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>` +
    `<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">` +
    `<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/>` +
    `</Relationships>`;

  const stylesXml =
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>` +
    `<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">` +
    `<fonts count="1"><font><sz val="11"/><name val="Calibri"/></font></fonts>` +
    `<fills count="1"><fill><patternFill patternType="none"/></fill></fills>` +
    `<borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders>` +
    `<cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>` +
    `<cellXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/></cellXfs>` +
    `</styleSheet>`;

  const contentTypesXml =
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>` +
    `<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">` +
    `<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>` +
    `<Default Extension="xml" ContentType="application/xml"/>` +
    `<Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>` +
    `<Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>` +
    `<Override PartName="/xl/sharedStrings.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sharedStrings+xml"/>` +
    `<Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>` +
    `</Types>`;

  return buildStoreZipArchive([
    { name: '[Content_Types].xml', payload: textEncoder.encode(contentTypesXml) },
    { name: '_rels/.rels', payload: textEncoder.encode(rootRelsXml) },
    { name: 'xl/workbook.xml', payload: textEncoder.encode(workbookXml) },
    { name: 'xl/_rels/workbook.xml.rels', payload: textEncoder.encode(workbookRelsXml) },
    { name: 'xl/styles.xml', payload: textEncoder.encode(stylesXml) },
    { name: 'xl/sharedStrings.xml', payload: textEncoder.encode(sharedStringsXml) },
    { name: 'xl/worksheets/sheet1.xml', payload: sheetXmlBytes },
  ]);
}

/**
 * Exports a columnar dataset in any of the 6 supported formats, automatically sharding
 * XLS/XLSX workbooks strictly below maxRowsPerShard (default 450,000 < 500,000 << 1,048,576).
 */
export function exportLosslessShardedDataset(
  baseName: string,
  format: ExportFormat,
  columnNames: readonly string[],
  columns: readonly Float64Array[],
  maxRowsPerXlsShard = DEFAULT_XLS_MAX_ROWS_PER_SHARD,
): ShardedExportBundle {
  if (maxRowsPerXlsShard <= 0 || maxRowsPerXlsShard >= 500_000) {
    throw new RangeError(`XLS/XLSX shard cap must be in (0, 500000), got ${maxRowsPerXlsShard}`);
  }
  const totalRows = columns.length > 0 ? columns[0]!.length : 0;
  for (const col of columns) {
    if (col.length !== totalRows) throw new RangeError('Column length mismatch in exportLosslessShardedDataset');
  }

  const shards: ExportShardArtifact[] = [];

  if (format === 'xlsx') {
    const shardCount = Math.max(1, Math.ceil(totalRows / maxRowsPerXlsShard));
    for (let s = 0; s < shardCount; s++) {
      const start = s * maxRowsPerXlsShard;
      const end = Math.min(totalRows, start + maxRowsPerXlsShard);
      const bytes = encodeOpenXmlXlsxShard(`Shard_${s + 1}`, columnNames, columns, start, end);
      shards.push({
        filename: shardCount === 1 ? `${baseName}.xlsx` : `${baseName}.part${String(s + 1).padStart(3, '0')}.xlsx`,
        format,
        shardIndex: s,
        totalShards: shardCount,
        rowCount: end - start,
        columnCount: columnNames.length,
        bytes,
        sha256: sha256Hex(bytes),
      });
    }
  } else {
    let bytes: Uint8Array;
    let ext: string;
    switch (format) {
      case 'parquet': bytes = encodeParquetBinary(columnNames, columns); ext = 'parquet'; break;
      case 'hdf5':    bytes = encodeHdf5Binary(columnNames, columns); ext = 'h5'; break;
      case 'duckdb':  bytes = encodeDuckDbSql(baseName, columnNames, columns); ext = 'duckdb.sql'; break;
      case 'npz':     bytes = encodeNpzBinary(columnNames, columns); ext = 'npz'; break;
      case 'csv':     bytes = encodeLosslessCsv(columnNames, columns); ext = 'csv'; break;
    }
    shards.push({
      filename: `${baseName}.${ext}`,
      format,
      shardIndex: 0,
      totalShards: 1,
      rowCount: totalRows,
      columnCount: columnNames.length,
      bytes,
      sha256: sha256Hex(bytes),
    });
  }

  const manifestStr = JSON.stringify({
    baseName,
    format,
    totalRows,
    columnNames,
    shards: shards.map(s => ({ filename: s.filename, rowCount: s.rowCount, sha256: s.sha256 })),
  });

  return {
    baseName,
    format,
    totalRows,
    columnNames: [...columnNames],
    shards,
    manifestSha256: sha256Hex(textEncoder.encode(manifestStr)),
  };
}
