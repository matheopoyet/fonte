import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { App } from './app/App'
import { requestPersistence } from './db/db'
import { seedExercises } from './features/exercises/seed'
import './app/styles.css'

requestPersistence()
seedExercises()

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
