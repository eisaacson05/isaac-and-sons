import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import {
  checkDimensions,
  checkFile,
  detectImageType,
  hasMetadata,
  isFourByThree,
  MAX_ORIGINAL_BYTES,
  MAX_VARIANT_BYTES,
  readImageSize,
  validateVariant,
} from '../../src/lib/image-rules';

// ---- Minimal file headers, enough for type and size detection ----

const u16 = (n: number) => [n >> 8, n & 0xff];
const u24le = (n: number) => [n & 0xff, (n >> 8) & 0xff, (n >> 16) & 0xff];
const text = (s: string) => [...s].map((c) => c.charCodeAt(0));

function png(width: number, height: number) {
  return new Uint8Array([
    ...[0x89, ...text('PNG\r\n'), 0x1a, 0x0a],
    ...[0, 0, 0, 13, ...text('IHDR')],
    ...[0, 0, ...u16(width), 0, 0, ...u16(height)],
    ...[8, 2, 0, 0, 0],
  ]);
}

function jpeg(width: number, height: number, { exif = false, padding = 0 } = {}) {
  const app0 = [0xff, 0xe0, ...u16(16), ...text('JFIF\0'), 1, 1, 0, 0, 1, 0, 1, 0, 0];
  const app1 = exif ? [0xff, 0xe1, ...u16(8), ...text('Exif\0\0')] : [];
  const sof = [0xff, 0xc0, ...u16(11), 8, ...u16(height), ...u16(width), 1, 1, 0x11, 0];
  const sos = [0xff, 0xda, ...u16(2)];
  return new Uint8Array([0xff, 0xd8, ...app0, ...app1, ...sof, ...sos, ...new Array(padding).fill(0)]);
}

function webp(width: number, height: number, { exif = false } = {}) {
  const chunk = exif
    ? [...text('VP8X'), 10, 0, 0, 0, 0x08, 0, 0, 0, ...u24le(width - 1), ...u24le(height - 1)]
    : [...text('VP8 '), 10, 0, 0, 0, 0, 0, 0, 0x9d, 0x01, 0x2a, width & 0xff, width >> 8, height & 0xff, height >> 8];
  return new Uint8Array([...text('RIFF'), 0, 0, 0, 0, ...text('WEBP'), ...chunk]);
}

describe('detectImageType', () => {
  it('recognizes JPEG, PNG and WebP by their bytes', () => {
    expect(detectImageType(jpeg(10, 10))).toBe('image/jpeg');
    expect(detectImageType(png(10, 10))).toBe('image/png');
    expect(detectImageType(webp(10, 10))).toBe('image/webp');
  });

  it('rejects everything else, whatever the file is called', () => {
    expect(detectImageType(new Uint8Array(text('GIF89a')))).toBeNull();
    expect(detectImageType(new Uint8Array(text('\0\0\0 ftypheic')))).toBeNull();
    expect(detectImageType(new Uint8Array(text('just some text')))).toBeNull();
    expect(detectImageType(new Uint8Array())).toBeNull();
  });
});

describe('readImageSize', () => {
  it('reads dimensions from each format', () => {
    expect(readImageSize(jpeg(1920, 1440))).toEqual({ width: 1920, height: 1440 });
    expect(readImageSize(png(4032, 3024))).toEqual({ width: 4032, height: 3024 });
    expect(readImageSize(webp(960, 720))).toEqual({ width: 960, height: 720 });
    expect(readImageSize(webp(480, 360, { exif: true }))).toEqual({ width: 480, height: 360 });
  });

  it('reads real files', () => {
    const seed = readFileSync('seed/images/seed-one-1-1920.webp');
    expect(readImageSize(seed)).toEqual({ width: 1920, height: 1440 });
    const photo = readFileSync('tests/fixtures/rotated-with-gps.jpg');
    expect(readImageSize(photo)).toEqual({ width: 1440, height: 1920 });
  });

  it('returns null for unreadable data', () => {
    expect(readImageSize(new Uint8Array(text('not an image')))).toBeNull();
  });
});

describe('aspect ratio', () => {
  it('accepts 4:3 within about 1%', () => {
    expect(isFourByThree({ width: 4032, height: 3024 })).toBe(true);
    expect(isFourByThree({ width: 1920, height: 1440 })).toBe(true);
    expect(isFourByThree({ width: 1920, height: 1452 })).toBe(true); // 0.8% off
    expect(isFourByThree({ width: 1920, height: 1428 })).toBe(true);
  });

  it('rejects other ratios', () => {
    expect(isFourByThree({ width: 1920, height: 1470 })).toBe(false); // 2% off
    expect(isFourByThree({ width: 1920, height: 1080 })).toBe(false); // 16:9
    expect(isFourByThree({ width: 3000, height: 2000 })).toBe(false); // 3:2
    expect(isFourByThree({ width: 2000, height: 2000 })).toBe(false);
  });
});

describe('checkFile (browser, before decoding)', () => {
  it('accepts the three formats', () => {
    expect(checkFile('image/jpeg', 5_000_000)).toBeNull();
    expect(checkFile('image/png', 5_000_000)).toBeNull();
    expect(checkFile('image/webp', 5_000_000)).toBeNull();
  });

  it('rejects unknown types and mentions HEIC', () => {
    expect(checkFile(null, 1000)).toMatch(/Not a JPEG, PNG, or WebP/);
    expect(checkFile(null, 1000)).toMatch(/HEIC/);
  });

  it('enforces the 25 MB limit', () => {
    expect(checkFile('image/jpeg', MAX_ORIGINAL_BYTES)).toBeNull();
    expect(checkFile('image/jpeg', MAX_ORIGINAL_BYTES + 1)).toMatch(/limit is 25\.0 MB/);
  });
});

describe('checkDimensions (browser, after decoding)', () => {
  it('accepts landscape 4:3 at or above the minimum', () => {
    expect(checkDimensions({ width: 1920, height: 1440 })).toBeNull();
    expect(checkDimensions({ width: 4032, height: 3024 })).toBeNull();
  });

  it('rejects portrait images', () => {
    expect(checkDimensions({ width: 3024, height: 4032 })).toMatch(/portrait/);
  });

  it('rejects other aspect ratios', () => {
    expect(checkDimensions({ width: 3840, height: 2160 })).toMatch(/not 4:3/);
  });

  it('rejects images below 1920 × 1440', () => {
    expect(checkDimensions({ width: 1600, height: 1200 })).toMatch(/minimum is 1920 × 1440/);
    expect(checkDimensions({ width: 1919, height: 1439 })).toMatch(/minimum/);
  });
});

describe('validateVariant (server)', () => {
  it('accepts WebP and JPEG variants of the expected width', () => {
    expect(validateVariant(webp(480, 360), 480)).toBeNull();
    expect(validateVariant(webp(960, 720), 960)).toBeNull();
    expect(validateVariant(jpeg(1920, 1440), 1920)).toBeNull();
    expect(validateVariant(new Uint8Array(readFileSync('seed/images/seed-one-1-960.webp')), 960)).toBeNull();
  });

  it('rejects other file types by magic bytes', () => {
    expect(validateVariant(png(480, 360), 480)).toMatch(/not a WebP or JPEG/);
    expect(validateVariant(new Uint8Array(text('<script>alert(1)</script>')), 480)).toMatch(/not a WebP or JPEG/);
  });

  it('rejects the wrong width', () => {
    expect(validateVariant(webp(960, 720), 480)).toMatch(/Expected 480px wide/);
    expect(validateVariant(webp(4032, 3024), 1920)).toMatch(/Expected 1920px wide/);
  });

  it('rejects the wrong aspect ratio', () => {
    expect(validateVariant(webp(1920, 1080), 1920)).toMatch(/Expected 1920px wide at 4:3/);
    expect(validateVariant(jpeg(480, 480), 480)).toMatch(/4:3/);
  });

  it('rejects variants over 1 MB', () => {
    expect(validateVariant(jpeg(1920, 1440, { padding: MAX_VARIANT_BYTES }), 1920)).toMatch(/limit is 1 MB/);
  });

  it('rejects variants that still carry EXIF metadata', () => {
    expect(validateVariant(jpeg(1920, 1440, { exif: true }), 1920)).toMatch(/metadata/);
    expect(validateVariant(webp(1920, 1440, { exif: true }), 1920)).toMatch(/metadata/);
  });
});

describe('hasMetadata', () => {
  it('finds EXIF in a real photo-like JPEG and none in a clean file', () => {
    expect(hasMetadata(readFileSync('tests/fixtures/rotated-with-gps.jpg'))).toBe(true);
    expect(hasMetadata(readFileSync('tests/fixtures/portrait.jpg'))).toBe(false);
    expect(hasMetadata(readFileSync('seed/images/seed-one-1-480.webp'))).toBe(false);
  });
});
