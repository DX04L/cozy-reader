import { beforeEach } from 'vitest';

// The app falls back to a zh-TW UI, and i18next saves that choice where the
// locale helpers read it. Tests expect English labels, language names and
// prices, so start each one in an English UI; a test can set another language.
const setEnglishUI = () => localStorage.setItem('i18nextLng', 'en');

// Now, for modules that read the language as they load.
setEnglishUI();
beforeEach(setEnglishUI);
