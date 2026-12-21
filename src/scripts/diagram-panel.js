// Opens the texts of a diagram node, from the diagram or from the list of
// services in a step. Used on /homelab, together with DiagramPanel.astro.

const panel = document.querySelector('.panel');
let opener;

function open(id, from) {
  opener = from;
  for (const details of panel.querySelectorAll('[data-details]')) {
    details.hidden = details.dataset.details !== id;
  }
  panel.setAttribute('aria-labelledby', `details-${id}`);
  panel.hidden = false;
  panel.scrollTop = 0;
  // Moves a keyboard or screen reader user to the text they asked for.
  panel.focus({ preventScroll: true });
}

function close() {
  panel.hidden = true;
  opener.focus({ preventScroll: true });
}

for (const node of document.querySelectorAll('[data-node]')) {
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
  if (event.key === 'Escape' && !panel.hidden) close();
});
