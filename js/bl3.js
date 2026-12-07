/* BL3 FORGE - 零依赖 BL3 存档 / 物品序列号核心
 * 格式参考：apocalyptech/bl3-cli-saveedit、gibbed/Borderlands3Protos、FromDarkHell/BL3SaveEditor
 * 本文件只做二进制编解码，不依赖网络。
 */
(function (global) {
  'use strict';

  const DB = global.BL3DATA;
  if (!DB) throw new Error('js/data.js 必须先加载');

  const enc = new TextEncoder();
  const dec = new TextDecoder('utf-8');

  /* ---------- 基础字节工具 ---------- */

  function concat() {
    let total = 0;
    for (const part of arguments) total += part.length;
    const out = new Uint8Array(total);
    let p = 0;
    for (const part of arguments) {
      out.set(part, p);
      p += part.length;
    }
    return out;
  }

  function hex(bytes) {
    return Array.from(bytes, b => b.toString(16).padStart(2, '0')).join('').toUpperCase();
  }

  function fromBase64(text) {
    const raw = atob(text.trim());
    const out = new Uint8Array(raw.length);
    for (let i = 0; i < raw.length; i++) out[i] = raw.charCodeAt(i);
    return out;
  }

  function toBase64(bytes) {
    let raw = '';
    for (let i = 0; i < bytes.length; i += 0x8000) {
      raw += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000));
    }
    return btoa(raw);
  }

  function readU32LE(buf, p) {
    return (buf[p] | (buf[p + 1] << 8) | (buf[p + 2] << 16) | (buf[p + 3] << 24)) >>> 0;
  }

  function readU16LE(buf, p) {
    return buf[p] | (buf[p + 1] << 8);
  }

  function writeU32LE(out, p, value) {
    out[p] = value & 0xff;
    out[p + 1] = (value >>> 8) & 0xff;
    out[p + 2] = (value >>> 16) & 0xff;
    out[p + 3] = (value >>> 24) & 0xff;
    return p + 4;
  }

  function writeU16LE(out, p, value) {
    out[p] = value & 0xff;
    out[p + 1] = (value >>> 8) & 0xff;
    return p + 2;
  }

  /* ---------- CRC32（zlib 标准，item serial 校验用） ---------- */

  const CRC_TABLE = (function () {
    const table = new Uint32Array(256);
    for (let i = 0; i < 256; i++) {
      let c = i;
      for (let k = 0; k < 8; k++) c = (c & 1) ? (0xedb88320 ^ (c >>> 1)) : (c >>> 1);
      table[i] = c >>> 0;
    }
    return table;
  })();

  function crc32(bytes) {
    let c = 0xffffffff;
    for (let i = 0; i < bytes.length; i++) c = CRC_TABLE[(c ^ bytes[i]) & 0xff] ^ (c >>> 8);
    return (c ^ 0xffffffff) >>> 0;
  }

  /* ---------- 通用 protobuf 编解码（保留未知字段） ---------- */

  function readVarint(buf, p) {
    let value = 0n;
    let shift = 0n;
    while (p < buf.length) {
      const byte = buf[p++];
      value |= BigInt(byte & 0x7f) << shift;
      if ((byte & 0x80) === 0) return { value, next: p };
      shift += 7n;
      if (shift > 70n) throw new Error('varint 过长');
    }
    throw new Error('varint 截断');
  }

  function encodeVarint(value) {
    let v = typeof value === 'bigint' ? value : BigInt(Math.trunc(value));
    const out = [];
    while (v >= 0x80n) {
      out.push(Number((v & 0x7fn) | 0x80n));
      v >>= 7n;
    }
    out.push(Number(v));
    return Uint8Array.from(out);
  }

  function pbDecode(buf) {
    const fields = [];
    let p = 0;
    while (p < buf.length) {
      const tag = readVarint(buf, p);
      p = tag.next;
      const no = Number(tag.value >> 3n);
      const wire = Number(tag.value & 7n);
      if (no === 0) throw new Error('protobuf field 0 非法');
      let value;
      if (wire === 0) {
        const v = readVarint(buf, p);
        value = v.value;
        p = v.next;
      } else if (wire === 1) {
        value = buf.slice(p, p + 8);
        p += 8;
      } else if (wire === 2) {
        const len = Number(readVarint(buf, p).value);
        const start = readVarint(buf, p).next;
        value = buf.slice(start, start + len);
        p = start + len;
      } else if (wire === 3 || wire === 4) {
        throw new Error('BL3 存档不应包含 protobuf group（wire type 3/4）');
      } else if (wire === 5) {
        value = buf.slice(p, p + 4);
        p += 4;
      } else {
        throw new Error('不支持的 protobuf wire type: ' + wire);
      }
      fields.push({ no, wire, value });
    }
    return fields;
  }

  function pbEncode(fields) {
    const chunks = [];
    for (const field of fields) {
      const wire = field.wire;
      chunks.push(encodeVarint((BigInt(field.no) << 3n) | BigInt(wire)));
      if (wire === 0) {
        let v;
        if (typeof field.value === 'bigint') v = field.value;
        else v = BigInt.asUintN(64, BigInt(Math.trunc(field.value)));
        chunks.push(encodeVarint(v));
      } else if (wire === 2) {
        const bytes = field.value instanceof Uint8Array ? field.value : enc.encode(String(field.value));
        chunks.push(encodeVarint(bytes.length));
        chunks.push(bytes);
      } else if (wire === 1 || wire === 5) {
        chunks.push(field.value);
      } else if (wire === 3) {
        chunks.push(pbEncode(field.value));
        chunks.push(encodeVarint((BigInt(field.no) << 3n) | 4n));
      } else {
        throw new Error('不支持写出的 wire type: ' + wire);
      }
    }
    return concat.apply(null, chunks);
  }

  function getFields(fields, no) {
    return fields.filter(f => f.no === no);
  }

  function getField(fields, no) {
    return fields.find(f => f.no === no) || null;
  }

  function getUint(fields, no, fallback) {
    const f = getField(fields, no);
    if (!f || f.wire !== 0) return fallback === undefined ? 0 : fallback;
    return Number(BigInt.asUintN(64, f.value));
  }

  function getInt(fields, no, fallback) {
    const f = getField(fields, no);
    if (!f || f.wire !== 0) return fallback === undefined ? 0 : fallback;
    return Number(BigInt.asIntN(64, f.value));
  }

  function getFloat(fields, no, fallback) {
    const f = getField(fields, no);
    if (!f || f.wire !== 5 || f.value.length < 4) return fallback === undefined ? 0 : fallback;
    return new DataView(f.value.buffer, f.value.byteOffset, 4).getFloat32(0, true);
  }

  function getBytes(fields, no) {
    const f = getField(fields, no);
    return f && f.wire === 2 ? f.value : null;
  }

  function getString(fields, no) {
    const bytes = getBytes(fields, no);
    return bytes ? dec.decode(bytes) : '';
  }

  function setField(fields, no, wire, value) {
    const idx = fields.findIndex(f => f.no === no);
    const field = { no, wire, value };
    if (idx >= 0) fields[idx] = field;
    else fields.push(field);
    return field;
  }

  function setUint(fields, no, value) {
    return setField(fields, no, 0, BigInt.asUintN(64, BigInt(Math.trunc(value))));
  }

  function setInt(fields, no, value) {
    return setField(fields, no, 0, BigInt.asUintN(64, BigInt(Math.trunc(value))));
  }

  function setBytes(fields, no, bytes) {
    return setField(fields, no, 2, bytes instanceof Uint8Array ? bytes : enc.encode(String(bytes)));
  }

  function setString(fields, no, value) {
    return setBytes(fields, no, enc.encode(value == null ? '' : String(value)));
  }

  function setFloat(fields, no, value) {
    const b = new Uint8Array(4);
    new DataView(b.buffer).setFloat32(0, Number(value), true);
    return setField(fields, no, 5, b);
  }

  function removeField(fields, no) {
    for (let i = fields.length - 1; i >= 0; i--) if (fields[i].no === no) fields.splice(i, 1);
  }

  function nested(bytes) {
    return bytes ? pbDecode(bytes) : [];
  }

  function nestedBytes(fields) {
    return pbEncode(fields);
  }

  /* ---------- GVAS 封套（PC 存档 / profile 通用） ---------- */

  const PREFIX_MAGIC = Uint8Array.from([
    0x71, 0x34, 0x36, 0xb3, 0x56, 0x63, 0x25, 0x5f,
    0xea, 0xe2, 0x83, 0x73, 0xf4, 0x98, 0xb8, 0x18,
    0x2e, 0xe5, 0x42, 0x2e, 0x50, 0xa2, 0x0f, 0x49,
    0x87, 0x24, 0xe6, 0x65, 0x9a, 0xf0, 0x7c, 0xd7,
  ]);

  const XOR_MAGIC = Uint8Array.from([
    0x7c, 0x07, 0x69, 0x83, 0x31, 0x7e, 0x0c, 0x82,
    0x5f, 0x2e, 0x36, 0x7f, 0x76, 0xb4, 0xa2, 0x71,
    0x38, 0x2b, 0x6e, 0x87, 0x39, 0x05, 0x02, 0xc6,
    0xcd, 0xd8, 0xb1, 0xcc, 0xa1, 0x33, 0xf9, 0xb6,
  ]);

  function decryptGvasData(encrypted) {
    const data = Uint8Array.from(encrypted);
    for (let i = data.length - 1; i >= 0; i--) {
      let b = i < 32 ? PREFIX_MAGIC[i] : data[i - 32];
      b ^= XOR_MAGIC[i % 32];
      data[i] ^= b;
    }
    return data;
  }

  function encryptGvasData(data) {
    const out = Uint8Array.from(data);
    for (let i = 0; i < out.length; i++) {
      let b = i < 32 ? PREFIX_MAGIC[i] : out[i - 32];
      b ^= XOR_MAGIC[i % 32];
      out[i] ^= b;
    }
    return out;
  }

  function readFString(buf, state) {
    const len = readU32LE(buf, state.p);
    state.p += 4;
    if (len === 0) return null;
    if (len === 1) return '';
    const bytes = buf.slice(state.p, state.p + len - 1);
    state.p += len;
    return dec.decode(bytes);
  }

  function writeFString(out, state, value) {
    if (value == null) {
      state.p = writeU32LE(out, state.p, 0);
    } else if (value === '') {
      state.p = writeU32LE(out, state.p, 1);
    } else {
      const bytes = enc.encode(value);
      state.p = writeU32LE(out, state.p, bytes.length + 1);
      out.set(bytes, state.p);
      state.p += bytes.length;
      out[state.p++] = 0;
    }
  }

  function openSave(buffer) {
    const buf = buffer instanceof Uint8Array ? buffer : new Uint8Array(buffer);
    if (buf.length < 5) throw new Error('文件太短');
    if (String.fromCharCode(buf[0], buf[1], buf[2], buf[3]) !== 'GVAS') {
      throw new Error('不是 GVAS 存档（请选择 profile.sav 或数字命名的 .sav）');
    }
    const state = { p: 4 };
    const header = {};
    header.sgVersion = readU32LE(buf, state.p); state.p += 4;
    header.pkgVersion = readU32LE(buf, state.p); state.p += 4;
    header.engineMajor = readU16LE(buf, state.p); state.p += 2;
    header.engineMinor = readU16LE(buf, state.p); state.p += 2;
    header.enginePatch = readU16LE(buf, state.p); state.p += 2;
    header.engineBuild = readU32LE(buf, state.p); state.p += 4;
    header.buildId = readFString(buf, state);
    header.fmtVersion = readU32LE(buf, state.p); state.p += 4;
    const count = readU32LE(buf, state.p); state.p += 4;
    header.customFormatData = [];
    for (let i = 0; i < count; i++) {
      const guid = buf.slice(state.p, state.p + 16); state.p += 16;
      const entry = readU32LE(buf, state.p); state.p += 4;
      header.customFormatData.push({ guid, entry });
    }
    header.sgType = readFString(buf, state);
    const dataLen = readU32LE(buf, state.p); state.p += 4;
    if (state.p + dataLen > buf.length) throw new Error('存档数据长度不匹配，文件可能已损坏');
    const encrypted = buf.slice(state.p, state.p + dataLen);
    const data = decryptGvasData(encrypted);
    const msg = pbDecode(data);
    header._originalLength = buf.length;
    return { header, msg, type: (header.sgType || '').toLowerCase() };
  }

  function writeSave(save) {
    const data = pbEncode(save.msg);
    const encrypted = encryptGvasData(data);
    let size = 4 + 4 + 4 + 2 + 2 + 2 + 4;
    const fstrSize = v => v == null ? 4 : (v === '' ? 4 : 4 + enc.encode(v).length + 1);
    size += fstrSize(save.header.buildId);
    size += 4 + 4;
    size += save.header.customFormatData.length * (16 + 4);
    size += fstrSize(save.header.sgType);
    size += 4 + encrypted.length;
    const out = new Uint8Array(size);
    let p = 0;
    out.set(enc.encode('GVAS'), 0); p = 4;
    p = writeU32LE(out, p, save.header.sgVersion);
    p = writeU32LE(out, p, save.header.pkgVersion);
    p = writeU16LE(out, p, save.header.engineMajor);
    p = writeU16LE(out, p, save.header.engineMinor);
    p = writeU16LE(out, p, save.header.enginePatch);
    p = writeU32LE(out, p, save.header.engineBuild);
    const state = { p };
    writeFString(out, state, save.header.buildId);
    state.p = writeU32LE(out, state.p, save.header.fmtVersion);
    state.p = writeU32LE(out, state.p, save.header.customFormatData.length);
    for (const entry of save.header.customFormatData) {
      out.set(entry.guid, state.p); state.p += 16;
      state.p = writeU32LE(out, state.p, entry.entry);
    }
    writeFString(out, state, save.header.sgType);
    state.p = writeU32LE(out, state.p, encrypted.length);
    out.set(encrypted, state.p);
    return out;
  }

  /* ---------- 物品序列号 ---------- */

  function bitsFor(category, version) {
    const cat = DB.serialDb[category];
    if (!cat) throw new Error('未知的配件类别: ' + category);
    let bits = cat.versions[0].bits;
    for (const entry of cat.versions) {
      if (entry.version > version) break;
      if (version >= entry.version) bits = entry.bits;
    }
    return bits;
  }

  function maxSerialVersion() {
    let max = 0;
    for (const cat of Object.values(DB.serialDb)) {
      for (const v of cat.versions) max = Math.max(max, v.version);
    }
    return max;
  }

  function assetAt(category, index) {
    if (!index || index < 1) return null;
    const assets = DB.serialDb[category] && DB.serialDb[category].assets;
    return assets && assets[index - 1] ? assets[index - 1] : null;
  }

  function indexOfAsset(category, path) {
    const assets = DB.serialDb[category] && DB.serialDb[category].assets;
    if (!assets) return 0;
    const idx = assets.indexOf(path);
    return idx >= 0 ? idx + 1 : 0;
  }

  function normBalance(value) {
    if (!value) return '';
    let v = value.toLowerCase();
    if (v.includes('.')) v = v.replace(/\.[^.]+$/, '');
    return v;
  }

  function balanceInvKey(balance) {
    if (!balance) return null;
    return DB.balanceInvKey[balance.toLowerCase()] || DB.balanceInvKey[normBalance(balance)] || null;
  }

  function balanceName(balance) {
    if (!balance) return '未知物品';
    const raw = DB.balanceName[normBalance(balance)] || balance.split('/').pop().split('.')[0];
    if (global.ZH && global.ZH.itemName) return global.ZH.itemName(raw, balance);
    return raw;
  }

  function partLabel(path) {
    if (!path) return '未知配件';
    if (global.ZH && global.ZH.partName) return global.ZH.partName(path, DB.partName[path]);
    if (DB.partName[path]) return DB.partName[path];
    const short = path.split('/').pop().split('.')[0];
    return short.replace(/^Part_/, '').replace(/_/g, ' ');
  }

  const SLOT_PATTERNS = [
    'StockMod', 'Foregrip', 'Barrel', 'Body', 'Grip', 'Mag', 'Scope', 'Stock',
    'Tracker', 'Elemental', 'Material', 'Prefix', 'Rarity', 'Ability',
    'SecondaryStats', 'PrimaryStats', 'Behavior', 'Augment', 'Skin'
  ];

  function partSlot(path) {
    if (global.ZH && global.ZH.slotZh) return global.ZH.slotZh(path);
    if (!path) return '未知';
    const short = path.split('/').pop().split('.')[0];
    for (const slot of SLOT_PATTERNS) {
      if (short.includes(slot)) return slot;
    }
    if (/MayhemLevel/i.test(short)) return '混乱等级';
    if (/EridianFabricator/i.test(path)) return '特殊';
    return '通用';
  }

  const MANUFACTURERS = {
    ATL: '阿特拉斯', JAK: '雅各布斯', TOR: '托格', DAL: '达尔', MAL: '马里旺',
    COV: 'COV', TED: '泰迪尔', VLA: '弗拉多夫', HW: '亥伯龙', PS: '潘戈林',
    AN: '安申', CVS: 'COV', ERI: '伊瑞德'
  };

  function manufacturerFromPath(path) {
    if (global.ZH && global.ZH.manufacturerName) return global.ZH.manufacturerName(path);
    if (!path) return '未知';
    const code = (path.match(/_([A-Z]{2,4})_/) || [])[1];
    if (code && MANUFACTURERS[code]) return MANUFACTURERS[code] + ' (' + code + ')';
    const short = path.split('/').pop().split('.')[0];
    return short.replace(/^Manufacturer_/, '') || '未知';
  }

  function classify(balance, invkey) {
    const p = (balance || '').toLowerCase();
    const k = (invkey || '').toLowerCase();
    if (p.includes('assaultrifle') || k.includes('_ar_')) return '突击步枪';
    if (p.includes('sniper') || k.includes('_sr_')) return '狙击步枪';
    if (p.includes('shotgun') || k.includes('_sg_')) return '霰弹枪';
    if (p.includes('smg') || k.includes('_sm')) return '冲锋枪';
    if (p.includes('pistol') || k.includes('_ps_')) return '手枪';
    if (p.includes('heavy') || k.includes('_hw_')) return '重武器';
    if (p.includes('grenade')) return '手雷';
    if (p.includes('shield')) return '护盾';
    if (p.includes('classmod')) return '职业模组';
    if (p.includes('artifact')) return '神器';
    if (p.includes('fabricator')) return '制造者';
    return '装备';
  }

  function xorData(data, seed) {
    if (seed === 0) return Uint8Array.from(data);
    let x = BigInt.asUintN(32, BigInt(seed >> 5));
    const mult = 0x10a860c1n;
    const mod = 0xfffffffbn;
    const out = new Uint8Array(data.length);
    for (let i = 0; i < data.length; i++) {
      x = (x * mult) % mod;
      out[i] = (data[i] ^ Number(x & 0xffn)) & 0xff;
    }
    return out;
  }

  function bogoDecrypt(data, seed) {
    const temp = xorData(data, seed);
    let steps = seed & 0x1f;
    if (temp.length === 0) steps = 0;
    else steps %= temp.length;
    if (steps === 0) return temp;
    return concat(temp.slice(temp.length - steps), temp.slice(0, temp.length - steps));
  }

  function bogoEncrypt(data, seed) {
    let steps = seed & 0x1f;
    if (data.length === 0) steps = 0;
    else steps %= data.length;
    const rotated = steps === 0 ? Uint8Array.from(data) : concat(data.slice(steps), data.slice(0, steps));
    return xorData(rotated, seed);
  }

  function decryptSerial(serial) {
    if (serial.length < 8) throw new Error('序列号太短');
    const outerVersion = serial[0];
    if (outerVersion < 3 || outerVersion > 5) throw new Error('不支持的序列号版本: ' + outerVersion);
    const view = new DataView(serial.buffer, serial.byteOffset, serial.byteLength);
    const seed = view.getInt32(1, false);
    const body = bogoDecrypt(serial.slice(5), seed);
    if (body.length < 2) throw new Error('序列号损坏');
    const stored = (body[0] << 8) | body[1];
    const crc = crc32(concat(serial.slice(0, 5), Uint8Array.from([0xff, 0xff]), body.slice(2)));
    const computed = ((crc >>> 16) ^ crc) & 0xffff;
    if (stored !== computed) throw new Error('序列号校验失败（可能不是有效 BL3 物品码）');
    return { data: body.slice(2), seed, outerVersion };
  }

  function encryptSerial(data, outerVersion, seed) {
    const header = new Uint8Array(5);
    header[0] = outerVersion;
    new DataView(header.buffer).setInt32(1, seed, false);
    const crc = crc32(concat(header, Uint8Array.from([0xff, 0xff]), data));
    const checksum = ((crc >>> 16) ^ crc) & 0xffff;
    const checksumBytes = Uint8Array.from([(checksum >>> 8) & 0xff, checksum & 0xff]);
    return concat(header, bogoEncrypt(concat(checksumBytes, data), seed));
  }

  class BitReader {
    constructor(bytes) {
      this.bits = [];
      for (const byte of bytes) {
        for (let i = 0; i < 8; i++) this.bits.push((byte >> i) & 1);
      }
      this.pos = 0;
    }
    read(count) {
      if (count < 0 || this.pos + count > this.bits.length) {
        throw new Error('序列号位数据不足，需要 ' + count + ' 位');
      }
      let value = 0;
      for (let i = 0; i < count; i++) value |= this.bits[this.pos++] << i;
      return value;
    }
    remaining() {
      return this.bits.slice(this.pos);
    }
  }

  class BitWriter {
    constructor() {
      this.bits = [];
    }
    write(value, count) {
      for (let i = 0; i < count; i++) this.bits.push((value >> i) & 1);
    }
    writeBits(bits) {
      for (const bit of bits) this.bits.push(bit ? 1 : 0);
    }
    bytes() {
      const padded = this.bits.slice();
      while (padded.length % 8) padded.push(0);
      const out = new Uint8Array(padded.length / 8);
      for (let i = 0; i < out.length; i++) {
        let byte = 0;
        for (let b = 0; b < 8; b++) byte |= padded[i * 8 + b] << b;
        out[i] = byte;
      }
      return out;
    }
  }

  function parseSerial(serial) {
    const decrypted = decryptSerial(serial);
    const reader = new BitReader(decrypted.data);
    if (reader.read(8) !== 128) throw new Error('序列号头校验失败（应为 128）');
    const version = reader.read(7);
    const balanceIdx = reader.read(bitsFor('InventoryBalanceData', version));
    const invDataIdx = reader.read(bitsFor('InventoryData', version));
    const manufacturerIdx = reader.read(bitsFor('ManufacturerData', version));
    const level = reader.read(7);
    const balance = assetAt('InventoryBalanceData', balanceIdx) || '';
    const invData = assetAt('InventoryData', invDataIdx) || '';
    const manufacturer = assetAt('ManufacturerData', manufacturerIdx) || '';
    const remainingBits = reader.remaining();

    const item = {
      serial: Uint8Array.from(serial),
      outerVersion: decrypted.outerVersion,
      seed: decrypted.seed,
      version,
      balanceIdx, invDataIdx, manufacturerIdx,
      balance, invData, manufacturer,
      level,
      remainingBits,
      partInvKey: balanceInvKey(balance),
      parts: [],
      generics: [],
      additional: [],
      rerolled: 0,
      canEditParts: false,
      partsWarning: ''
    };

    if (!item.partInvKey || !DB.serialDb[item.partInvKey]) {
      item.partsWarning = '该物品的配件数据库缺失，只能修改等级';
      return item;
    }

    try {
      const partBits = bitsFor(item.partInvKey, version);
      const count = reader.read(6);
      for (let i = 0; i < count; i++) {
        const idx = reader.read(partBits);
        item.parts.push({ idx, path: assetAt(item.partInvKey, idx) || '', name: partLabel(assetAt(item.partInvKey, idx)) });
      }
      const genericBits = bitsFor('InventoryGenericPartData', version);
      const gcount = reader.read(4);
      for (let i = 0; i < gcount; i++) {
        const idx = reader.read(genericBits);
        item.generics.push({ idx, path: assetAt('InventoryGenericPartData', idx) || '', name: partLabel(assetAt('InventoryGenericPartData', idx)) });
      }
      const acount = reader.read(8);
      for (let i = 0; i < acount; i++) item.additional.push(reader.read(8));
      item.numCustoms = reader.read(4);
      item.rerolled = decrypted.outerVersion >= 4 ? reader.read(8) : 0;
      const trailing = reader.remaining();
      if (trailing.length > 7 || trailing.some(b => b !== 0)) {
        item.partsWarning = '存在未知尾部位，配件列表仅供查看，改动可能被游戏忽略';
      } else {
        item.canEditParts = true;
      }
    } catch (e) {
      item.partsWarning = '配件解析失败：' + e.message;
    }
    return item;
  }

  function rebuildSerial(item, changedParts) {
    const writer = new BitWriter();
    writer.write(128, 8);
    writer.write(item.version, 7);
    writer.write(item.balanceIdx, bitsFor('InventoryBalanceData', item.version));
    writer.write(item.invDataIdx, bitsFor('InventoryData', item.version));
    writer.write(item.manufacturerIdx, bitsFor('ManufacturerData', item.version));
    writer.write(Math.max(0, Math.min(127, item.level)), 7);

    if (changedParts) {
      item.version = maxSerialVersion();
      const partBits = bitsFor(item.partInvKey, item.version);
      const genericBits = bitsFor('InventoryGenericPartData', item.version);
      writer.write(item.parts.length, 6);
      for (const part of item.parts) writer.write(part.idx, partBits);
      writer.write(item.generics.length, 4);
      for (const part of item.generics) writer.write(part.idx, genericBits);
      writer.write(item.additional.length, 8);
      for (const value of item.additional) writer.write(value, 8);
      writer.write(item.numCustoms || 0, 4);
      if (item.outerVersion >= 4) writer.write(item.rerolled || 0, 8);
    } else {
      writer.writeBits(item.remainingBits);
    }

    const serial = encryptSerial(writer.bytes(), item.outerVersion, 0);
    return parseSerial(serial);
  }

  function itemMayhem(item) {
    for (const part of item.generics || []) {
      const m = (part.path || '').match(/MayhemLevel_(\d+)/i);
      if (m) return Number(m[1]);
    }
    return 0;
  }

  function itemCode(serial) {
    return 'BL3(' + toBase64(serial) + ')';
  }

  function serialFromCode(code) {
    const text = String(code || '').trim();
    if (!/^BL3\(/i.test(text) || !text.endsWith(')')) throw new Error('物品码必须以 BL3( 开头并以 ) 结尾');
    return fromBase64(text.slice(4, -1));
  }

  /* ---------- 存档字段辅助 ---------- */

  function levelFromXp(xp) {
    const list = DB.xp;
    let level = 0;
    for (const req of list) {
      if (xp >= req) level++;
      else break;
    }
    return level;
  }

  function xpForLevel(level, top) {
    const list = DB.xp;
    const l = Math.max(1, Math.min(list.length - 1, Math.floor(level)));
    return top && l < list.length - 1 ? list[l] - 1 : list[l - 1];
  }

  function items(save) {
    return getFields(save.msg, 10).map((field, index) => {
      const inner = pbDecode(field.value);
      const serialBytes = getBytes(inner, 1);
      let parsed = null;
      let error = '';
      if (serialBytes) {
        try {
          parsed = parseSerial(serialBytes);
        } catch (e) {
          error = e.message;
        }
      }
      return {
        index,
        field,
        inner,
        parsed,
        error,
        pickup: getInt(inner, 2, index),
        flags: getInt(inner, 3, 0),
        skin: getString(inner, 4),
        name: parsed ? balanceName(parsed.balance) : '无法识别的物品',
        type: parsed ? classify(parsed.balance, parsed.partInvKey) : '未知',
        level: parsed ? parsed.level : 0,
        mayhem: parsed ? itemMayhem(parsed) : 0,
      };
    });
  }

  function writeItem(entry) {
    if (entry.parsed) {
      entry.parsed = rebuildSerial(entry.parsed, false);
      setBytes(entry.inner, 1, entry.parsed.serial);
    }
    entry.field.value = pbEncode(entry.inner);
  }

  function applyItems(save, entries) {
    const all = getFields(save.msg, 10);
    for (const entry of entries) {
      const idx = all.indexOf(entry.field);
      if (idx >= 0) all[idx].value = pbEncode(entry.inner);
    }
  }

  /* ---------- 导出 ---------- */

  global.BL3 = {
    DB,
    concat, hex, fromBase64, toBase64,
    crc32,
    pbDecode, pbEncode,
    getField, getFields, getUint, getInt, getFloat, getBytes, getString,
    setField, setUint, setInt, setBytes, setString, setFloat, removeField,
    nested, nestedBytes,
    openSave, writeSave,
    bitsFor, maxSerialVersion, assetAt, indexOfAsset,
    normBalance, balanceInvKey, balanceName, partLabel, partSlot,
    manufacturerFromPath, classify,
    decryptSerial, encryptSerial, parseSerial, rebuildSerial, itemMayhem,
    itemCode, serialFromCode,
    levelFromXp, xpForLevel,
    items, writeItem, applyItems,
  };
})(window);
