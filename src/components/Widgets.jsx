import { useEffect } from 'react'
import { animate, motion, useMotionValue, useReducedMotion, useTransform } from 'motion/react'
import { Moon, Sun } from 'lucide-react'
import { easeOut, hover, rise, spring } from '../lib/motion.js'

export function Button({ variant = 'ghost', className = '', children, ...props }) {
  const off = props.disabled
  return (
    <motion.button type="button" className={`btn btn-${variant} ${className}`} whileHover={off ? undefined : hover.button}
      whileTap={off ? undefined : hover.tap} transition={spring.bouncy} {...props}>
      {children}
    </motion.button>
  )
}

export function ThemeToggle({ theme, onChange }) {
  const dark = theme === 'dark'
  return (
    <Button className="btn-icon" onClick={() => onChange(dark ? 'light' : 'dark')} aria-label={dark ? 'Switch to light theme' : 'Switch to dark theme'}>
      <motion.span key={theme} className="icon" initial={{ y: 16, rotate: -60, opacity: 0 }} animate={{ y: 0, rotate: 0, opacity: 1 }} transition={spring.bouncy}>
        {dark ? <Moon size={19} aria-hidden /> : <Sun size={19} aria-hidden />}
      </motion.span>
    </Button>
  )
}

// Counts from the previous value to the new one; jumps straight there under reduced motion.
function CountUp({ value, format }) {
  const reduce = useReducedMotion()
  const current = useMotionValue(reduce ? value : 0)
  const text = useTransform(current, (v) => format(v))
  useEffect(() => {
    if (reduce) {
      current.set(value)
      return undefined
    }
    const controls = animate(current, value, { duration: 1.1, ease: easeOut })
    return () => controls.stop()
  }, [value, reduce, current])
  return (
    <>
      <motion.span aria-hidden>{text}</motion.span>
      <span className="sr-only">{format(value)}</span>
    </>
  )
}

// A numeric value counts up; text (such as a group name) is shown as it is.
export function Kpi({ label, value, format, sub, icon: Icon, tone = 1 }) {
  return (
    <motion.div variants={rise}>
      <motion.article className="card kpi" tabIndex={0} initial="rest" animate="rest" whileHover="hover" whileFocus="hover"
        variants={{ rest: { y: 0, scale: 1 }, hover: hover.card }} transition={spring.bouncy}>
        <div className="kpi-head">
          <span>{label}</span>
          <motion.span className={`kpi-icon tone-${tone}`} variants={{ rest: { scale: 1, rotate: 0 }, hover: hover.icon }} transition={spring.bouncy}>
            <Icon size={20} aria-hidden />
          </motion.span>
        </div>
        {typeof value === 'number' ? <strong><CountUp value={value} format={format} /></strong> : <strong className="words">{value}</strong>}
        <small>{sub}</small>
      </motion.article>
    </motion.div>
  )
}
