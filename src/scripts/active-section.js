// Marks the navigation link of the section on screen. Used on the home page.

const links = [...document.querySelectorAll('nav a[href^="#"]')];
const sections = links.map((link) => document.querySelector(link.hash));

function mark(section) {
  for (const link of links) {
    if (link.hash === `#${section.id}`) link.setAttribute('aria-current', 'true');
    else link.removeAttribute('aria-current');
  }
}

// The current section is the last one whose top is above a reading line. The line
// moves down the screen along with the scroll bar, from the top of the screen to
// the bottom. A fixed line would never reach the last section, because the page
// is short and ends before that section gets anywhere near the top.
function sectionOnScreen() {
  const end = document.documentElement.scrollHeight - innerHeight;
  const line = end > 0 ? (scrollY / end) * innerHeight : 0;
  // 1 covers the fractions of a pixel left over at the end of the page.
  return sections.findLast((section) => section.getBoundingClientRect().top <= line + 1) ?? sections[0];
}

// What was clicked counts as current even if the page is too short to bring it
// to the top. The scrolling that the click causes must not undo that.
let jumped = false;

for (const [i, link] of links.entries()) {
  link.addEventListener('click', () => {
    jumped = true;
    mark(sections[i]);
  });
}

addEventListener(
  'scroll',
  () => {
    if (!jumped) mark(sectionOnScreen());
    jumped = false;
  },
  { passive: true },
);

const linked = sections.find((section) => `#${section.id}` === location.hash);
jumped = linked !== undefined;
mark(linked ?? sectionOnScreen());
