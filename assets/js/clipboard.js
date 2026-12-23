// Shared clipboard behavior. data-copy names an element ID; data-copy-text holds a literal command;
// Read the target on each click so citation tabs can change it. Buttons stay hidden without the API.
import { wireCopyButton } from './lib/copy.js';

document.querySelectorAll('[data-copy], [data-copy-text]').forEach(wireCopyButton);
