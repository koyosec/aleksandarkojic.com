// Tells CSS where the mouse is, for the faint light behind the home page. The
// light itself is in index.astro, and without these two values there is none.

// Asked again on every move, because both can change during a visit.
const mouse = matchMedia('(pointer: fine)');
const stillness = matchMedia('(prefers-reduced-motion: reduce)');
const { style } = document.body;

addEventListener('pointermove', ({ pointerType, clientX, clientY }) => {
  // A laptop with a touch screen has a mouse too, so the event is checked as well.
  if (!mouse.matches || stillness.matches || pointerType === 'touch') return;
  style.setProperty('--spot-x', `${clientX}px`);
  style.setProperty('--spot-y', `${clientY}px`);
});

stillness.addEventListener('change', () => {
  style.removeProperty('--spot-x');
  style.removeProperty('--spot-y');
});
