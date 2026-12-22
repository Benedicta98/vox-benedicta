import { createRoot } from 'react-dom/client';
import './styles.css';
import { App } from './App';
import { startWorker } from './pwa';
import { keepLocale } from './i18n';

// The website passes on the language its visitor was reading.
const asked = new URLSearchParams(location.search).get('lang');
if (asked === 'hu' || asked === 'en') { keepLocale(asked); history.replaceState(history.state, '', location.pathname + location.hash); }

createRoot(document.getElementById('root')!).render(<App />);
startWorker();
