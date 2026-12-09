import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter } from 'react-router-dom';

import { App } from './App.jsx';
import { FeedbackProvider } from './components/ui/feedback.jsx';
import { ApiError } from './lib/api-client.js';
import { AuthProvider } from './lib/auth-context.jsx';
import { SiteTheme } from './lib/site.js';
import './styles/index.css';

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 30_000,
      refetchOnWindowFocus: false,
      retry(failureCount, error) {
        // Retrying a 401/403/404/422 just burns time and rate limit — the
        // answer will not change. Only transient failures are worth retrying.
        if (error instanceof ApiError && error.status >= 400 && error.status < 500) return false;
        return failureCount < 2;
      },
    },
  },
});

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <QueryClientProvider client={queryClient}>
      {/* Router outside AuthProvider: the provider's redirects on session
          expiry need navigation to already exist. */}
      <BrowserRouter>
        <AuthProvider>
          {/* Toasts and confirmations, available to every screen (Phase 34). */}
          <FeedbackProvider>
            {/* Phase 41: the brand colour from Site Configuration, on every screen. */}
            <SiteTheme />
            <App />
          </FeedbackProvider>
        </AuthProvider>
      </BrowserRouter>
    </QueryClientProvider>
  </StrictMode>,
);
