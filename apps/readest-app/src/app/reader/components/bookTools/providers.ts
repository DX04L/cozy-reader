// Every book type with its own tools registers here.
import { registerBookTools } from './registry';
import { bibleTools } from './bible/bibleTools';

registerBookTools(bibleTools);
