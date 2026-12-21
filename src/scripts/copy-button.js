// Makes a "Copy" button. Used by copy-code.js and copy-email.js.
// The button is made here and not in the HTML, so that a visitor without
// JavaScript never sees a button that does nothing.

const COPIED_MS = 2000;

export function copyButton(text) {
  const button = document.createElement('button');
  button.type = 'button';
  button.textContent = 'Copy';

  let timer;
  button.addEventListener('click', async () => {
    try {
      await navigator.clipboard.writeText(text);
      button.textContent = 'Copied';
    } catch {
      // The browser can refuse, for example when permission is blocked.
      button.textContent = 'Copy failed';
    }
    // A second click must restart the two seconds, not end them early.
    clearTimeout(timer);
    timer = setTimeout(() => (button.textContent = 'Copy'), COPIED_MS);
  });
  return button;
}
