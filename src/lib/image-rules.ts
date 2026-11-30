// Image upload rules, shared by the admin upload script (browser) and the
// upload endpoint (server). Nothing in here may depend on browser or
// Worker APIs.

export const VARIANT_WIDTHS = [480, 960, 1920] as const;
export const MIN_WIDTH = 1920;
export const MIN_HEIGHT = 1440;
export const ASPECT = 4 / 3;
export const ASPECT_TOLERANCE = 0.01;
export const MAX_ORIGINAL_BYTES = 25 * 1024 * 1024;
export const MAX_VARIANT_BYTES = 1024 * 1024;
export const TARGET_LARGE_BYTES = 500 * 1024;
export const MAX_IMAGES_PER_PROJECT = 20;

export type ImageType = 'image/jpeg' | 'image/png' | 'image/webp';
export type Size = { width: number; height: number };

const ascii = (bytes: Uint8Array, start: number, length: number) =>
  String.fromCharCode(...bytes.subarray(start, start + length));

/** Identify the file type from its first bytes, ignoring name and MIME type. */
export function detectImageType(bytes: Uint8Array): ImageType | null {
  if (bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) return 'image/jpeg';
  if (ascii(bytes, 0, 8) === '\x89PNG\r\n\x1a\n') return 'image/png';
  if (ascii(bytes, 0, 4) === 'RIFF' && ascii(bytes, 8, 4) === 'WEBP') return 'image/webp';
  return null;
}

/** Walk the segments of a JPEG up to the start of image data. */
function* jpegSegments(bytes: Uint8Array) {
  let i = 2;
  while (i + 4 <= bytes.length && bytes[i] === 0xff) {
    const marker = bytes[i + 1];
    if (marker === 0xda) return; // start of scan
    const length = (bytes[i + 2] << 8) | bytes[i + 3];
    yield { marker, start: i + 4 };
    i += 2 + length;
  }
}

/** Read pixel dimensions from the file header. Does not apply EXIF rotation. */
export function readImageSize(bytes: Uint8Array): Size | null {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const type = detectImageType(bytes);

  if (type === 'image/png' && bytes.length >= 24) {
    return { width: view.getUint32(16), height: view.getUint32(20) };
  }

  if (type === 'image/jpeg') {
    for (const { marker, start } of jpegSegments(bytes)) {
      // SOF0..SOF15, except DHT (C4), JPG (C8) and DAC (CC).
      const isSof = marker >= 0xc0 && marker <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(marker);
      if (isSof && start + 5 <= bytes.length) {
        return { width: view.getUint16(start + 3), height: view.getUint16(start + 1) };
      }
    }
    return null;
  }

  if (type === 'image/webp' && bytes.length >= 30) {
    const chunk = ascii(bytes, 12, 4);
    if (chunk === 'VP8 ') {
      return {
        width: view.getUint16(26, true) & 0x3fff,
        height: view.getUint16(28, true) & 0x3fff,
      };
    }
    if (chunk === 'VP8L') {
      const bits = view.getUint32(21, true);
      return { width: (bits & 0x3fff) + 1, height: ((bits >> 14) & 0x3fff) + 1 };
    }
    if (chunk === 'VP8X') {
      return {
        width: (bytes[24] | (bytes[25] << 8) | (bytes[26] << 16)) + 1,
        height: (bytes[27] | (bytes[28] << 8) | (bytes[29] << 16)) + 1,
      };
    }
  }

  return null;
}

/** True if a JPEG or WebP carries EXIF or XMP metadata (where GPS data lives). */
export function hasMetadata(bytes: Uint8Array): boolean {
  const type = detectImageType(bytes);
  if (type === 'image/jpeg') {
    for (const { marker } of jpegSegments(bytes)) {
      if (marker === 0xe1) return true; // APP1: EXIF or XMP
    }
  }
  if (type === 'image/webp' && ascii(bytes, 12, 4) === 'VP8X') {
    return (bytes[20] & 0x0c) !== 0; // EXIF and XMP flags
  }
  return false;
}

export function isFourByThree({ width, height }: Size): boolean {
  return Math.abs(width / height - ASPECT) / ASPECT <= ASPECT_TOLERANCE;
}

const megabytes = (bytes: number) => (bytes / 1024 / 1024).toFixed(1);

/**
 * First check on a file the user picked: type (from its bytes) and size.
 * Returns a message explaining the problem, or null if the file is acceptable.
 */
export function checkFile(type: ImageType | null, bytes: number): string | null {
  if (!type) {
    return 'Not a JPEG, PNG, or WebP file. iPhone HEIC photos are not accepted.';
  }
  if (bytes > MAX_ORIGINAL_BYTES) {
    return `File is ${megabytes(bytes)} MB. The limit is ${megabytes(MAX_ORIGINAL_BYTES)} MB.`;
  }
  return null;
}

/**
 * Second check on a picked file, once it has been decoded: landscape 4:3 and
 * large enough. The size must already account for EXIF orientation.
 */
export function checkDimensions({ width, height }: Size): string | null {
  const size = `${width} × ${height}`;
  if (height > width) {
    return `Image is ${size} (portrait). Only landscape 4:3 is accepted.`;
  }
  if (!isFourByThree({ width, height })) {
    return `Image is ${size}, which is not 4:3.`;
  }
  if (width < MIN_WIDTH || height < MIN_HEIGHT) {
    return `Image is ${size}. The minimum is ${MIN_WIDTH} × ${MIN_HEIGHT}.`;
  }
  return null;
}

/**
 * Check one resized variant as received by the server.
 * Returns a message explaining the problem, or null if it is acceptable.
 */
export function validateVariant(bytes: Uint8Array, expectedWidth: number): string | null {
  if (bytes.length > MAX_VARIANT_BYTES) {
    return `The ${expectedWidth}px variant is ${megabytes(bytes.length)} MB. The limit is 1 MB.`;
  }
  const type = detectImageType(bytes);
  if (type !== 'image/webp' && type !== 'image/jpeg') {
    return `The ${expectedWidth}px variant is not a WebP or JPEG file.`;
  }
  const size = readImageSize(bytes);
  if (!size) {
    return `Could not read the dimensions of the ${expectedWidth}px variant.`;
  }
  if (size.width !== expectedWidth || !isFourByThree(size)) {
    return `The ${expectedWidth}px variant is ${size.width} × ${size.height}. Expected ${expectedWidth}px wide at 4:3.`;
  }
  if (hasMetadata(bytes)) {
    return `The ${expectedWidth}px variant contains EXIF or XMP metadata.`;
  }
  return null;
}

/** File extension stored for a variant type. */
export function extensionFor(type: ImageType): 'webp' | 'jpg' {
  return type === 'image/webp' ? 'webp' : 'jpg';
}
