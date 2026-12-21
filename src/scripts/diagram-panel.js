// Shows the texts of one diagram node in the panel (DiagramPanel.astro). Used on
// /homelab. On wide screens the panel is always there and follows the story; on
// others it opens for a node that was clicked, in the diagram or in a step's list.

const story = document.querySelector('.story');
const panel = document.querySelector('.panel');
const announcement = document.querySelector('.announcement');
const nodes = document.querySelectorAll('[data-node]');
const wide = matchMedia('(min-width: 102.5rem)');

let featured; // The main node of the current step.
let opener; // What was clicked, or undefined while the panel follows the story.

function fill(id) {
  for (const details of panel.querySelectorAll('[data-details]')) {
    details.hidden = details.dataset.details !== id;
  }
  panel.setAttribute('aria-labelledby', `details-${id}`);
  panel.scrollTop = 0;
  const visible = wide.matches || opener;
  for (const node of nodes) node.classList.toggle('is-shown', Boolean(visible) && node.dataset.node === id);
}

function open(id, from) {
  opener = from;
  story.classList.add('has-panel');
  fill(id);
  if (wide.matches) {
    // The focus stays on the node, so the texts have to be read out this way.
    announcement.textContent = panel.innerText;
  } else {
    panel.setAttribute('role', 'dialog');
    panel.focus({ preventScroll: true });
  }
}

// Back to following the story. On wide screens that changes only the texts.
function close() {
  const from = opener;
  const losesFocus = !wide.matches && panel.contains(document.activeElement);
  opener = undefined;
  story.classList.remove('has-panel');
  panel.setAttribute('role', 'region');
  announcement.textContent = '';
  fill(featured);
  // A panel that disappears must not take the keyboard focus with it.
  if (losesFocus) from?.focus({ preventScroll: true });
}

/** Called by scroll-focus.js. A new step takes over from a clicked node. */
export function followStep(id) {
  featured = id;
  close();
}

for (const node of nodes) {
  node.addEventListener('click', () => open(node.dataset.node, node));
  // A shape in an SVG is not a real button, so the keys must be added by hand.
  node.addEventListener('keydown', (event) => {
    if (event.key !== 'Enter' && event.key !== ' ') return;
    event.preventDefault(); // Space would scroll the page.
    open(node.dataset.node, node);
  });
}

// Made here and not in the HTML, so nobody without JavaScript gets a dead button.
for (const service of document.querySelectorAll('[data-service]')) {
  const button = document.createElement('button');
  button.type = 'button';
  button.textContent = service.textContent;
  button.addEventListener('click', () => open(service.dataset.service, button));
  service.replaceChildren(button);
}

panel.querySelector('button').addEventListener('click', close);
document.addEventListener('keydown', (event) => {
  if (event.key === 'Escape' && opener) close();
});
wide.addEventListener('change', close);
