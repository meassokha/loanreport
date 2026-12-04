// Motion tokens for the Claymorphism style at "expressive" intensity.
export const spring = {
  snappy: { type: 'spring', stiffness: 520, damping: 34, mass: 0.6 },
  smooth: { type: 'spring', stiffness: 320, damping: 32 },
  bouncy: { type: 'spring', stiffness: 420, damping: 16 },
}

export const hover = {
  card: { y: -4, scale: 1.02 },
  panel: { y: -2 },
  button: { scale: 1.05 },
  tap: { scale: 0.93 },
  icon: { scale: 1.15, rotate: 8 },
}

export const easeOut = [0.16, 1, 0.3, 1]
export const stagger = { show: { transition: { staggerChildren: 0.06 } } }
export const rise = { hidden: { opacity: 0, y: 14 }, show: { opacity: 1, y: 0, transition: { duration: 0.35, ease: easeOut } } }
