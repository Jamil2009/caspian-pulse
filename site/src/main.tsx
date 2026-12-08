import '@fontsource-variable/montserrat';
import '@fontsource-variable/inter';
import './styles/app.css';
import './styles/sections.css';
import './styles/ideas.css';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { I18nProvider } from './i18n/context';
import { App } from './ui/App';

const root = document.getElementById('root');
if (!root) throw new Error('#root missing');

createRoot(root).render(
  <StrictMode>
    <I18nProvider>
      <App />
    </I18nProvider>
  </StrictMode>,
);
