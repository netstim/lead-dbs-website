// A click on a modal <dialog>'s backdrop closes it, but only when the press also began on the backdrop
// (a text selection dragged out of the box doesn't) and it isn't the second click of a double-click
// whose first click opened the dialog.
export function closeOnBackdrop(dialog, close = () => dialog.close()) {
  let down = false;
  dialog.addEventListener('pointerdown', (event) => { down = event.target === dialog; });
  return (event) => {
    const hit = event.target === dialog && down && event.detail < 2;
    down = false;
    if (hit) close();
    return hit;
  };
}
