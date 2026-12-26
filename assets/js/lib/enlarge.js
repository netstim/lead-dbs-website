// Shows a picture large (the gallery's lightbox, a figure in the manual): at once as the small one that is on the page already,
// and as the large one as soon as that can be drawn, so that nothing flashes and an earlier picture never shows for the next.
const wanted = new WeakMap();

export function enlarge(img, small, address) {
  img.src = small.currentSrc || small.src;
  img.alt = small.alt;
  wanted.set(img, address);
  const large = new Image();
  large.src = address;
  large.decode().then(() => { if (wanted.get(img) === address) img.src = address; }).catch(() => {});
}
