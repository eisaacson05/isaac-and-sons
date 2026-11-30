// Downloads the seed placeholder images from placehold.co into seed/images/.
// The results are committed, so this only needs to run again if the image
// list in seed/data.mjs changes.
import { writeFile } from 'node:fs/promises';
import { projects, seedKey, variants } from '../seed/data.mjs';

for (const project of projects) {
  for (const image of project.images) {
    for (const { width, height } of variants) {
      const text = `4:3 ${width}x${height}\\n${image.name}`.replaceAll(' ', '+');
      const url = `https://placehold.co/${width}x${height}/${image.color}/ffffff.webp?text=${text}`;
      const response = await fetch(url);
      if (!response.ok) throw new Error(`${url}: ${response.status}`);
      const file = `seed/images/${seedKey(image.name)}-${width}.webp`;
      await writeFile(file, Buffer.from(await response.arrayBuffer()));
      console.log(file);
    }
  }
}
