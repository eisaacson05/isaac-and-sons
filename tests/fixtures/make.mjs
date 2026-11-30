// Regenerates the image fixtures used by the E2E upload test.
// Needs ImageMagick (`brew install imagemagick`). The results are committed,
// so this only needs to run if the fixtures change.
//
//   node tests/fixtures/make.mjs
import { execFileSync } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';

const dir = new URL('.', import.meta.url).pathname;
const magick = (...args) => execFileSync('magick', args);

// Rejected files.
magick('-size', '1600x1200', 'gradient:#a33-#33a', `${dir}too-small.png`);
magick('-size', '1920x1080', 'gradient:#3a3-#33a', `${dir}not-4x3.webp`);
magick('-size', '1440x1920', 'gradient:#aa3-#3aa', `${dir}portrait.jpg`);
writeFileSync(`${dir}not-an-image.jpg`, 'This is a text file with a .jpg name.\n');

// Accepted file, built like an iPhone photo: the pixels are stored sideways
// (1440 x 1920) with EXIF orientation 6, so it displays as 1920 x 1440, and
// it carries GPS coordinates that the upload must strip.
magick('-size', '1440x1920', 'gradient:#255-#a52', '-strip', `${dir}plain.jpg`);
const jpeg = readFileSync(`${dir}plain.jpg`);
execFileSync('rm', [`${dir}plain.jpg`]);

const u16 = (n) => [n >> 8, n & 0xff];
const u32 = (n) => [n >>> 24, (n >> 16) & 0xff, (n >> 8) & 0xff, n & 0xff];
const entry = (tag, type, count, value) => [...u16(tag), ...u16(type), ...u32(count), ...value];
const rationals = (...numbers) => numbers.flatMap((n) => [...u32(n), ...u32(1)]);

const gpsIfdOffset = 8 + 2 + 2 * 12 + 4;
const gpsDataOffset = gpsIfdOffset + 2 + 4 * 12 + 4;
const tiff = [
  ...[0x4d, 0x4d, 0x00, 0x2a], ...u32(8), // big-endian TIFF header
  ...u16(2), // IFD0: two entries
  ...entry(0x0112, 3, 1, [...u16(6), 0, 0]), // Orientation = 6
  ...entry(0x8825, 4, 1, u32(gpsIfdOffset)), // pointer to the GPS IFD
  ...u32(0),
  ...u16(4), // GPS IFD: four entries
  ...entry(1, 2, 2, [0x4e, 0, 0, 0]), // latitude ref "N"
  ...entry(2, 5, 3, u32(gpsDataOffset)), // latitude
  ...entry(3, 2, 2, [0x57, 0, 0, 0]), // longitude ref "W"
  ...entry(4, 5, 3, u32(gpsDataOffset + 24)), // longitude
  ...u32(0),
  ...rationals(44, 58, 40),
  ...rationals(93, 15, 54),
];
const exif = [...Buffer.from('Exif\0\0'), ...tiff];
const app1 = Buffer.from([0xff, 0xe1, ...u16(exif.length + 2), ...exif]);

// Insert the EXIF segment right after the JPEG start marker.
writeFileSync(`${dir}rotated-with-gps.jpg`, Buffer.concat([jpeg.subarray(0, 2), app1, jpeg.subarray(2)]));
console.log('Fixtures written to tests/fixtures/');
