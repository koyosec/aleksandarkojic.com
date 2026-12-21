// Adds a "Copy" button above every code block in a post. Used by ReadingLayout.
import { copyButton } from './copy-button.js';

for (const pre of document.querySelectorAll('.prose pre')) {
  const language = document.createElement('span');
  language.textContent = pre.dataset.language ?? '';

  const block = document.createElement('div');
  const bar = document.createElement('div');
  bar.className = 'code-bar';
  bar.append(language, copyButton(pre.textContent.trimEnd()));
  pre.replaceWith(block);
  block.append(bar, pre);
}
