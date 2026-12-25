import '@fontsource-variable/public-sans';
import { createRoot } from 'react-dom/client';
import { language } from '../shared/i18n';
import { App } from './App';
import { AppProvider } from './state';
import './styles.css';

document.documentElement.lang = language();

createRoot(document.getElementById('root') as HTMLElement).render(
  <AppProvider>
    <App />
  </AppProvider>,
);
