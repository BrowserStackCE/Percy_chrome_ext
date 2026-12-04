import React from 'react';
import ReactDOM from 'react-dom/client';
import { HelpPage } from './HelpPage';
import './help.css';

ReactDOM.createRoot(document.getElementById('root') as HTMLElement).render(
  <React.StrictMode>
    <HelpPage />
  </React.StrictMode>,
);
