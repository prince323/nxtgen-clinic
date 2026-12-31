import React from 'react'
import ReactDOM from 'react-dom/client'
import { BrowserRouter } from 'react-router-dom'
import App from './App'
import './styles.css'
import { ClinicProvider } from './store/ClinicContext'
ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode><BrowserRouter><ClinicProvider><App /></ClinicProvider></BrowserRouter></React.StrictMode>
)
if ('serviceWorker' in navigator && import.meta.env.DEV) {
  void navigator.serviceWorker.getRegistrations().then(async registrations => {
    const appScope = new URL('/', window.location.origin).href
    const registration = registrations.find(item => item.scope === appScope)
    if (registration && await registration.unregister() && navigator.serviceWorker.controller) {
      window.location.reload()
    }
  }).catch(console.error)
} else if ('serviceWorker' in navigator) {
  window.addEventListener('load', () => navigator.serviceWorker
    .register('/sw.js', { updateViaCache: 'none' })
    .catch(console.error))
}