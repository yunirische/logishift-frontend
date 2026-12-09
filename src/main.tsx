import React from 'react'
import ReactDOM from 'react-dom/client'
import App from './App.tsx'
import './index.css'
import { reconcilePwaServiceWorker } from './services/pwaServiceWorker'
import LandingView from './views/LandingView'
import AnalyticsConsent from './components/AnalyticsConsent'
import { MARKETING_HOSTNAME } from './config/demo'

// Global error handler for unhandled promise rejections
window.addEventListener('unhandledrejection', (event) => {
  console.error('Unhandled promise rejection:', event.reason);
  // In production, send to monitoring service
  if (process.env.NODE_ENV === 'production') {
    // TODO: Send to Sentry or similar service
  }
});

reconcilePwaServiceWorker();

const root = document.getElementById('root')!
if (
  root.dataset.prerendered === 'landing' &&
  window.location.hostname === MARKETING_HOSTNAME &&
  window.location.pathname === '/'
) {
  ReactDOM.hydrateRoot(root, (
    <React.StrictMode>
      <LandingView prerendered />
      <AnalyticsConsent />
    </React.StrictMode>
  ))
} else {
  ReactDOM.createRoot(root).render(
    <React.StrictMode>
      <App />
    </React.StrictMode>,
  )
}
