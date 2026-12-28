import {createRoot} from 'react-dom/client';
import {registerSW} from 'virtual:pwa-register';
import App from './App.tsx';
import './index.css';

// Auto-update service worker when new version is published
registerSW({immediate: true});

createRoot(document.getElementById('root')!).render(<App />);
