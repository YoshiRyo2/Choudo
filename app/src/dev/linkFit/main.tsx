import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { LinkFitPage } from './LinkFitPage';
import '../../ui/styles.css';
import './linkFit.css';

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <LinkFitPage />
  </StrictMode>,
);
