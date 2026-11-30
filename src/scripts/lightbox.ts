// Full-screen image viewer for project pages.
// The <dialog> element provides Escape to close, a focus trap, and returning
// focus to the thumbnail that opened it. This script adds next/previous by
// button, arrow key and swipe.

const links = [...document.querySelectorAll<HTMLAnchorElement>('a[data-lightbox]')];
const dialog = document.querySelector<HTMLDialogElement>('.lightbox');

if (dialog && links.length > 0) {
  const image = dialog.querySelector<HTMLImageElement>('.lightbox__image')!;
  const count = dialog.querySelector<HTMLElement>('.lightbox__count')!;
  let current = 0;

  const show = (index: number) => {
    current = (index + links.length) % links.length;
    const link = links[current];
    image.src = link.href;
    image.alt = link.querySelector('img')?.alt ?? '';
    count.textContent = `${current + 1} / ${links.length}`;
  };

  links.forEach((link, index) => {
    link.addEventListener('click', (event) => {
      event.preventDefault();
      show(index);
      dialog.showModal();
    });
  });

  dialog.querySelector('.lightbox__close')!.addEventListener('click', () => dialog.close());
  dialog.querySelector('.lightbox__prev')!.addEventListener('click', () => show(current - 1));
  dialog.querySelector('.lightbox__next')!.addEventListener('click', () => show(current + 1));

  dialog.addEventListener('keydown', (event) => {
    if (event.key === 'ArrowLeft') show(current - 1);
    if (event.key === 'ArrowRight') show(current + 1);
  });

  // Clicking the dark area around the image closes the viewer.
  dialog.addEventListener('click', (event) => {
    if (event.target === dialog) dialog.close();
  });

  // Swipe left or right on touch devices.
  let startX = 0;
  dialog.addEventListener('touchstart', (event) => {
    startX = event.touches[0].clientX;
  });
  dialog.addEventListener('touchend', (event) => {
    const distance = event.changedTouches[0].clientX - startX;
    if (Math.abs(distance) > 40) show(current + (distance < 0 ? 1 : -1));
  });
}
