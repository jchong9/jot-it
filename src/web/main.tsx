import '@fontsource-variable/atkinson-hyperlegible-next'
import { createRoot } from 'react-dom/client'
import './styles/index.css'
import { App } from './App.tsx'
import { Failure } from './shell/Failure.tsx'
import { UpdateNotice } from './shell/UpdateNotice.tsx'

createRoot(document.getElementById('root')!).render(<><Failure><App /></Failure>{import.meta.env.VITE_PHONE && <UpdateNotice />}</>)
