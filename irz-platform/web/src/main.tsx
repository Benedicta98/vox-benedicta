import { createRoot } from 'react-dom/client';
import './styles.css';
import { App } from './App';
import { startWorker } from './pwa';

createRoot(document.getElementById('root')!).render(<App />);
startWorker();
