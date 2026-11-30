import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { RouterProvider } from 'react-router-dom';
import ThemeProvider from './contexts/ThemeContext';
import LayoutProvider from './contexts/LayoutContext';
import DownloadProvider from './contexts/DownloadContext';
import { router } from './routes/route';
import './main.css';

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <ThemeProvider>
      <LayoutProvider>
        <DownloadProvider>
          <RouterProvider router={router} />
        </DownloadProvider>
      </LayoutProvider>
    </ThemeProvider>
  </StrictMode>,
);
