import React from 'react';
import { createRoot } from 'react-dom/client';
// Roboto is bundled so the app looks the same offline (MUI's default font). Only the weights MUI uses.
import '@fontsource/roboto/latin-400.css';
import '@fontsource/roboto/latin-500.css';
import '@fontsource/roboto/latin-700.css';
import App from './App.jsx';
import { api } from './api.js';
import './styles.css';

createRoot(document.getElementById('root')).render(<App />);

// "Window still open" signal for the Java side. Normally Java sees the window close directly;
// this is the backup it uses when it can't (then it stops after 10 minutes without any call).
const ping = () => api.ping().catch(() => {});
setInterval(ping, 30000);
document.addEventListener('visibilitychange', () => { if (!document.hidden) ping(); });
