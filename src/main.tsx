import React from 'react'
import ReactDOM from 'react-dom/client'
import App from './App.tsx'
import './index.css'
import { reconcilePwaServiceWorker } from './services/pwaServiceWorker'
import LandingView from './views/LandingView'
import AnalyticsConsent from './components/AnalyticsConsent'
import { isMarketingHostname } from './config/demo'
import { getMarketingPage } from './config/marketingPages'
import MarketingPageView from './views/MarketingPageView'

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
const { hostname, pathname } = window.location
const topic = isMarketingHostname(hostname) ? getMarketingPage(pathname) : undefined
const prerendered = root.dataset.prerendered === (topic?.slug ?? 'landing')

if (isMarketingHostname(hostname) && (topic || (pathname === '/' && prerendered))) {
  const view = (
    <React.StrictMode>
      {topic ? <MarketingPageView page={topic} prerendered={prerendered} /> : <LandingView prerendered />}
      <AnalyticsConsent />
    </React.StrictMode>
  )
  if (prerendered) ReactDOM.hydrateRoot(root, view)
  else ReactDOM.createRoot(root).render(view)
} else {
  ReactDOM.createRoot(root).render(
    <React.StrictMode>
      <App />
    </React.StrictMode>,
  )
}
