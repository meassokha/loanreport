import { useCallback, useEffect, useState } from 'react'
import { Menu } from 'lucide-react'
import { useMediaQuery, usePersistentState } from '../lib/hooks.js'
import { MobileSidebar, Sidebar } from './Sidebar.jsx'
import { Button } from './Widgets.jsx'

export default function AppShell({ groups, activeId, onSelect, actions, children }) {
  const desktop = useMediaQuery('(min-width: 1024px)')
  const wide = useMediaQuery('(min-width: 1280px)')
  const [choice, setChoice] = usePersistentState('sidebar-collapsed', null)
  const collapsed = choice ?? !wide
  const [drawer, setDrawer] = useState(false)
  const toggle = useCallback(() => setChoice(!collapsed), [collapsed, setChoice])
  const close = useCallback(() => setDrawer(false), [])

  useEffect(() => {
    const onKey = (e) => {
      if (!(e.ctrlKey || e.metaKey) || e.key.toLowerCase() !== 'b') return
      e.preventDefault()
      if (desktop) toggle()
      else setDrawer((open) => !open)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [desktop, toggle])

  const nav = { groups, activeId, onSelect }
  return (
    <div className="app">
      <a href="#main" className="skip-link">Skip to content</a>
      {desktop
        ? <Sidebar {...nav} collapsed={collapsed} onToggle={toggle} />
        : <MobileSidebar {...nav} open={drawer} onClose={close} />}
      <div className="column">
        <header className="topbar">
          {!desktop && <Button className="btn-icon" onClick={() => setDrawer(true)} aria-label="Open navigation" aria-expanded={drawer}><Menu size={19} aria-hidden /></Button>}
          <div className="topbar-actions">{actions}</div>
        </header>
        <main id="main" tabIndex={-1}>{children}</main>
      </div>
    </div>
  )
}
