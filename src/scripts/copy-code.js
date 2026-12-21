// Adds a "Copy" button above every code block in a post. Used by ReadingLayout.
// The button is made here and not in the HTML, so that a visitor without
// JavaScript never sees a button that does nothing.

const COPIED_MS = 2000;

for (const pre of document.querySelectorAll('.prose pre')) {
  const language = document.createElement('span');
  language.textContent = pre.dataset.language ?? '';

  const button = document.createElement('button');
  button.type = 'button';
  button.textContent = 'Copy';

  let timer;
  button.addEventListener('click', async () => {
    try {
      await navigator.clipboard.writeText(pre.textContent.trimEnd());
      button.textContent = 'Copied';
    } catch {
      // The browser can refuse, for example when permission is blocked.
      button.textContent = 'Copy failed';
    }
    // A second click must restart the two seconds, not end them early.
    clearTimeout(timer);
    timer = setTimeout(() => (button.textContent = 'Copy'), COPIED_MS);
  });

  const block = document.createElement('div');
  const bar = document.createElement('div');
  bar.className = 'code-bar';
  bar.append(language, button);
  pre.replaceWith(block);
  block.append(bar, pre);
}
