// Adds a "Copy" button next to the email address on the home page, for visitors
// whose computer has no mail program to open the link.
import { copyButton } from './copy-button.js';

const email = document.querySelector('#email');
const button = copyButton(email.textContent);
// Screen readers then say what the button copies.
button.setAttribute('aria-describedby', email.id);
email.after(button);
