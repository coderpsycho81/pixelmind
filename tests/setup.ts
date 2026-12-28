import { setLang } from '../src/i18n';
import 'fake-indexeddb/auto';

// The default follows the machine's language; tests read English.
setLang('en');
