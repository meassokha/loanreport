import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { AnimatePresence, motion, useReducedMotion } from 'motion/react'
import { Landmark, PanelLeftClose, PanelLeftOpen, X } from 'lucide-react'
import { hover, spring } from '../lib/motion.js'
import { Button } from './Widgets.jsx'

function NavLink({ item, active, collapsed, onSelect }) {
  const ref = useRef(null)
  const [tip, setTip] = useState(null)
  const show = () => {
    const box = ref.current.getBoundingClientRect()
    setTip({ top: box.top + box.height / 2, left: box.right + 12 })
  }
  const hide = () => setTip(null)
  const Icon = item.icon
  return (
    <li>
      <motion.button ref={ref} type="button" className="nav-link" aria-current={active ? 'page' : undefined}
        aria-label={collapsed ? item.label : undefined} onClick={() => onSelect(item.id)}
        onHoverStart={show} onHoverEnd={hide} onFocus={show} onBlur={hide}
        initial="rest" animate="rest" whileHover="hover" whileFocus="hover" whileTap="tap">
        {active && <motion.span layoutId="nav-active" className="nav-active" transition={spring.snappy} />}
        <motion.span className="nav-wash" variants={{ rest: { opacity: 0 }, hover: { opacity: 1 }, tap: { opacity: 1 } }} />
        <motion.span className="nav-icon" variants={{ rest: { scale: 1, rotate: 0 }, hover: hover.icon, tap: { scale: 0.9 } }} transition={spring.bouncy}>
          <Icon size={20} aria-hidden />
        </motion.span>
        {!collapsed && (
          <motion.span className="nav-label" initial={{ opacity: 0, x: -8 }} animate={{ opacity: 1, x: 0, transition: { delay: 0.06 } }}>{item.label}</motion.span>
        )}
        {item.badge > 0 && (collapsed ? <span className="nav-dot" aria-hidden /> : <span className="nav-badge">{item.badge}</span>)}
      </motion.button>
      {/* portaled so the sidebar's overflow:hidden can't clip it */}
      {collapsed && tip && createPortal(<div role="tooltip" className="nav-tooltip" style={tip}>{item.badge ? `${item.label} (${item.badge})` : item.label}</div>, document.body)}
    </li>
  )
}

function NavList({ groups, activeId, onSelect, collapsed }) {
  return (
    <nav className="nav">
      {groups.map((group) => (
        <div key={group.title}>
          {collapsed ? <hr /> : <p className="nav-group">{group.title}</p>}
          <ul>
            {group.items.map((item) => <NavLink key={item.id} item={item} active={item.id === activeId} collapsed={collapsed} onSelect={onSelect} />)}
          </ul>
        </div>
      ))}
    </nav>
  )
}

function Brand() {
  return (
    <div className="brand">
      <motion.span className="brand-mark" whileHover={{ rotate: -8, scale: 1.08 }} transition={spring.bouncy}><Landmark size={20} aria-hidden /></motion.span>
      <span>Loan Insights</span>
    </div>
  )
}

export function Sidebar({ collapsed, onToggle, ...nav }) {
  const reduce = useReducedMotion()
  const Toggle = collapsed ? PanelLeftOpen : PanelLeftClose
  return (
    <motion.aside id="app-sidebar" className={`sidebar${collapsed ? ' collapsed' : ''}`} aria-label="Main navigation" initial={false}
      animate={{ width: collapsed ? 76 : 264 }} transition={reduce ? { duration: 0 } : spring.smooth}>
      <div className="sidebar-head">
        {!collapsed && <Brand />}
        <Button className="btn-icon" onClick={onToggle} aria-expanded={!collapsed} aria-controls="app-sidebar"
          aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'} title={`${collapsed ? 'Expand' : 'Collapse'} sidebar (Ctrl+B)`}>
          <motion.span key={String(collapsed)} className="icon" initial={{ opacity: 0, rotate: -90 }} animate={{ opacity: 1, rotate: 0 }}>
            <Toggle size={19} aria-hidden />
          </motion.span>
        </Button>
      </div>
      <NavList {...nav} collapsed={collapsed} />
    </motion.aside>
  )
}

export function MobileSidebar({ open, onClose, onSelect, ...nav }) {
  const panel = useRef(null)
  useEffect(() => {
    if (!open) return undefined
    const onKey = (e) => e.key === 'Escape' && onClose()
    window.addEventListener('keydown', onKey)
    panel.current?.querySelector('button')?.focus()
    return () => window.removeEventListener('keydown', onKey)
  }, [open, onClose])
  return (
    <AnimatePresence>
      {open && <motion.div key="scrim" className="scrim" onClick={onClose} initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} />}
      {open && (
        <motion.div key="drawer" ref={panel} className="sidebar drawer" role="dialog" aria-modal="true" aria-label="Main navigation"
          initial={{ x: '-110%' }} animate={{ x: 0, transition: spring.smooth }} exit={{ x: '-110%', transition: { duration: 0.2 } }}>
          <div className="sidebar-head">
            <Brand />
            <Button className="btn-icon" onClick={onClose} aria-label="Close navigation"><X size={19} aria-hidden /></Button>
          </div>
          <NavList {...nav} collapsed={false} onSelect={(id) => { onSelect(id); onClose() }} />
        </motion.div>
      )}
    </AnimatePresence>
  )
}
