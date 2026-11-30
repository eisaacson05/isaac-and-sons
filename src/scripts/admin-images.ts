// Admin project page: image upload, reorder, cover, alt text and delete.
// Files are checked and resized here in the browser. Re-encoding through a
// canvas is what strips EXIF data (including GPS) before anything is sent.
import {
  checkDimensions,
  checkFile,
  detectImageType,
  TARGET_LARGE_BYTES,
  VARIANT_WIDTHS,
} from '../lib/image-rules';

const section = document.querySelector<HTMLElement>('#images')!;
const list = document.querySelector<HTMLUListElement>('#image-list')!;
const log = document.querySelector<HTMLUListElement>('#upload-log')!;
const input = document.querySelector<HTMLInputElement>('#upload')!;
const projectId = section.dataset.projectId;
const maxImages = Number(section.dataset.max);

async function api(path: string, init: RequestInit): Promise<string | null> {
  const response = await fetch(`/admin/api/${path}`, init);
  if (response.ok) return null;
  const body = (await response.json().catch(() => null)) as { error?: string } | null;
  return body?.error ?? `Request failed (${response.status}).`;
}

const jsonBody = (data: unknown): RequestInit => ({
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify(data),
});

/** Re-read this page and swap in the current image section. */
async function refresh() {
  const html = await (await fetch(location.href)).text();
  const fresh = new DOMParser().parseFromString(html, 'text/html');
  list.innerHTML = fresh.querySelector('#image-list')!.innerHTML;
  section.querySelector('h2')!.textContent = fresh.querySelector('#images h2')!.textContent;
}

// ---- Upload ----

function encode(canvas: HTMLCanvasElement, type: string, quality: number): Promise<Blob> {
  return new Promise((resolve, reject) =>
    canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error('Encoding failed'))), type, quality),
  );
}

/** Resize to one variant width and encode. Returns WebP, or JPEG if the browser cannot encode WebP. */
async function makeVariant(bitmap: ImageBitmap, width: number): Promise<Blob> {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = Math.round((width * bitmap.height) / bitmap.width);
  const context = canvas.getContext('2d')!;
  context.imageSmoothingQuality = 'high';
  context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);

  const probe = await encode(canvas, 'image/webp', 0.82);
  const type = probe.type === 'image/webp' ? 'image/webp' : 'image/jpeg';

  // Only the largest variant needs a size target; lower the quality until it fits.
  const isLargest = width === VARIANT_WIDTHS[VARIANT_WIDTHS.length - 1];
  let blob = type === 'image/webp' ? probe : await encode(canvas, type, 0.82);
  for (let quality = 0.72; isLargest && blob.size > TARGET_LARGE_BYTES && quality > 0.4; quality -= 0.1) {
    blob = await encode(canvas, type, quality);
  }
  return blob;
}

/** Check, resize and upload one file. Returns an error message, or null on success. */
async function upload(file: File): Promise<string | null> {
  const header = new Uint8Array(await file.slice(0, 32).arrayBuffer());
  const fileProblem = checkFile(detectImageType(header), file.size);
  if (fileProblem) return fileProblem;

  let bitmap: ImageBitmap;
  try {
    // 'from-image' applies the EXIF orientation, so a rotated phone photo
    // is measured and drawn the way it is meant to be seen.
    bitmap = await createImageBitmap(file, { imageOrientation: 'from-image' });
  } catch {
    return 'The image could not be read. The file may be damaged.';
  }
  const sizeProblem = checkDimensions(bitmap);
  if (sizeProblem) return sizeProblem;

  const form = new FormData();
  for (const width of VARIANT_WIDTHS) {
    form.append(`v${width}`, await makeVariant(bitmap, width));
  }
  bitmap.close();
  return api(`projects/${projectId}/images`, { method: 'POST', body: form });
}

function logLine(text: string, className: string): HTMLLIElement {
  const item = document.createElement('li');
  item.textContent = text;
  item.className = className;
  log.appendChild(item);
  return item;
}

input.addEventListener('change', async () => {
  log.replaceChildren();
  let count = list.children.length;

  for (const file of input.files ?? []) {
    const line = logLine(`${file.name}: processing…`, '');
    const problem = count >= maxImages ? `A project can have at most ${maxImages} images.` : await upload(file);
    if (problem) {
      line.textContent = `${file.name}: rejected. ${problem}`;
      line.className = 'rejected';
    } else {
      line.textContent = `${file.name}: uploaded.`;
      line.className = 'uploaded';
      count++;
    }
  }

  input.value = '';
  await refresh();
});

// ---- Alt text, cover, delete ----

const idOf = (element: Element) => element.closest('li')!.dataset.id;

/** Wait for an API call, show its error if any, then redraw the list. */
async function run(request: Promise<string | null>, redraw = true) {
  const problem = await request;
  if (problem) logLine(problem, 'rejected');
  if (redraw) await refresh();
}

list.addEventListener('change', (event) => {
  const target = event.target as HTMLInputElement;
  const isCover = target.type === 'radio';
  const body = isCover ? { cover: true } : { alt: target.value };
  // Alt text saves without a redraw, so typing in the next field is not interrupted.
  run(api(`images/${idOf(target)}`, { method: 'PATCH', ...jsonBody(body) }), isCover);
});

list.addEventListener('click', (event) => {
  const button = (event.target as Element).closest('[data-delete]');
  if (button && confirm('Delete this image?')) {
    run(api(`images/${idOf(button)}`, { method: 'DELETE' }));
  }
});

// ---- Drag to reorder ----

let dragged: HTMLElement | null = null;

list.addEventListener('dragstart', (event) => {
  dragged = (event.target as Element).closest('li');
  dragged?.classList.add('dragging');
});

list.addEventListener('dragover', (event) => {
  event.preventDefault();
  const over = (event.target as Element).closest('li');
  if (!dragged || !over || over === dragged) return;
  // Drop before or after the hovered item, depending on which half the pointer is in.
  const box = over.getBoundingClientRect();
  const after = event.clientX > box.left + box.width / 2;
  over.insertAdjacentElement(after ? 'afterend' : 'beforebegin', dragged);
});

list.addEventListener('dragend', () => {
  dragged?.classList.remove('dragging');
  dragged = null;
  const ids = [...list.children].map((item) => Number((item as HTMLElement).dataset.id));
  run(api(`projects/${projectId}/order`, { method: 'POST', ...jsonBody({ ids }) }));
});

// ---- Confirm before deleting the project ----

document.querySelector<HTMLFormElement>('form[data-confirm]')?.addEventListener('submit', (event) => {
  if (!confirm((event.target as HTMLFormElement).dataset.confirm)) event.preventDefault();
});
