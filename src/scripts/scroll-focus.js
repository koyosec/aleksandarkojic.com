// Highlights the part of the homelab diagram that the step on screen is about.
// Used on /homelab. What each step highlights is in its data attributes.
import { followStep } from './diagram-panel.js';

const diagrams = document.querySelectorAll('svg[data-diagram]');
const steps = document.querySelectorAll('[data-step-id]');

let current;

function show(step) {
  if (step === current) return;
  current = step;
  for (const other of steps) other.classList.toggle('is-current', other === step);
  const wanted = new Set([...step.dataset.nodes.split(' '), ...step.dataset.links.split(' ')]);
  for (const diagram of diagrams) {
    diagram.dataset.step = step.dataset.stepId;
    for (const item of diagram.querySelectorAll('[data-node], [data-link]')) {
      // One line in the small drawing can stand for several links.
      const ids = (item.dataset.node ?? item.dataset.link).split(' ');
      const inFocus = ids.some((id) => wanted.has(id));
      item.classList.toggle('is-focus', inFocus);
      item.classList.toggle('is-dim', !inFocus);
    }
  }
  followStep(step.dataset.featured);
}

// A link such as /homelab#jarvis must be right at once, before any scrolling.
const linked = document.getElementById(location.hash.slice(1));
show(linked?.matches('[data-step-id]') ? linked : steps[0]);
document.querySelector('.story').classList.add('is-live');

// The current step is the last one whose top has passed a line at 60% of the
// screen height. The line is below the middle because on a phone the diagram
// covers the top half. The huge top margin keeps steps above the screen counted,
// so jumping straight to the end of the page works too.
const passed = new Set();
const observer = new IntersectionObserver(
  (entries) => {
    for (const { target, isIntersecting } of entries) {
      if (isIntersecting) passed.add(target);
      else passed.delete(target);
    }
    show([...steps].findLast((step) => passed.has(step)) ?? steps[0]);
  },
  { rootMargin: '100000px 0px -40% 0px' },
);
for (const step of steps) observer.observe(step);
