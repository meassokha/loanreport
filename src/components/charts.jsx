import { useEffect, useId, useRef, useState } from 'react'
import { motion } from 'motion/react'
import { fmt, short } from '../lib/analyze.js'
import { easeOut, hover, rise, spring } from '../lib/motion.js'

export function Card({ title, note, actions, children, wide }) {
  return (
    <motion.section className={wide ? 'card panel wide' : 'card panel'} initial={rise.hidden} animate={rise.show}
      whileHover={hover.panel} transition={spring.snappy}>
      <header>
        <div>
          <h2>{title}</h2>
          {note && <p className="note">{note}</p>}
        </div>
        {actions}
      </header>
      {children}
    </motion.section>
  )
}

export function Segmented({ options, value, onChange }) {
  const pill = useId()
  return (
    <div className="segmented">
      {options.map(([id, label]) => (
        <motion.button key={id} type="button" aria-pressed={id === value} onClick={() => onChange(id)} whileTap={hover.tap}>
          {id === value && <motion.span layoutId={pill} className="segmented-pill" transition={spring.snappy} />}
          <span>{label}</span>
        </motion.button>
      ))}
    </div>
  )
}

export function Legend({ items }) {
  return (
    <ul className="legend">
      {items.map((i) => <li key={i.key}><span style={{ background: i.color }} />{i.label}</li>)}
    </ul>
  )
}

export function BarList({ items, format = fmt, detail, color = 'var(--series-1)', onSelect }) {
  const max = Math.max(...items.map((i) => i.value), 0)
  if (!items.length) return <p className="empty">No data for the current filters.</p>
  return (
    <ul className="barlist">
      {items.map((i) => (
        <li key={i.label} title={`${i.label}: ${fmt(i.value)}`}>
          {onSelect ? <button className="label link" onClick={() => onSelect(i)}>{i.label}</button> : <span className="label">{i.label}</span>}
          <span className="track">
            <motion.span style={{ width: `${max ? (i.value / max) * 100 : 0}%`, backgroundColor: color }}
              initial={{ scaleX: 0 }} animate={{ scaleX: 1 }} transition={{ duration: 0.6, ease: easeOut }} />
          </span>
          <span className="value">{format(i.value)}{detail && <small>{detail(i)}</small>}</span>
        </li>
      ))}
    </ul>
  )
}

function useWidth() {
  const ref = useRef(null)
  const [width, setWidth] = useState(600)
  useEffect(() => {
    const observer = new ResizeObserver(([e]) => setWidth(Math.max(280, e.contentRect.width)))
    observer.observe(ref.current)
    return () => observer.disconnect()
  }, [])
  return [ref, width]
}

function niceMax(v) {
  if (v <= 0) return 1
  const step = 10 ** Math.floor(Math.log10(v))
  return [1, 2, 2.5, 5, 10].map((m) => m * step).find((m) => m >= v)
}

const LEFT = 46
const BOTTOM = 24
const TOP = 10

// data: [{ key, label, ... }]; series: [{ key, label, color }] read from each datum.
export function Chart({ data, series, type = 'bar', height = 240, format = short, max: fixedMax, tooltipExtra }) {
  const [ref, width] = useWidth()
  const [hover, setHover] = useState(null)
  const plotW = width - LEFT - 8
  const plotH = height - TOP - BOTTOM
  const totals = data.map((d) => (type === 'bar' ? series.reduce((a, s) => a + (d[s.key] || 0), 0) : Math.max(...series.map((s) => d[s.key] || 0))))
  const max = fixedMax ?? niceMax(Math.max(...totals, 0))
  const slot = plotW / Math.max(data.length, 1)
  const barW = Math.max(1, Math.min(48, slot - 2))
  const x = (i) => LEFT + slot * i + slot / 2
  const y = (v) => TOP + plotH - (v / max) * plotH
  const every = Math.max(1, Math.ceil(data.length / Math.floor(plotW / 74)))
  const active = hover != null && hover < data.length ? data[hover] : null

  return (
    <div className="chart" ref={ref}>
      <svg width={width} height={height} role="img" onMouseLeave={() => setHover(null)}
        onMouseMove={(e) => {
          const i = Math.floor((e.clientX - e.currentTarget.getBoundingClientRect().left - LEFT) / slot)
          setHover(i >= 0 && i < data.length ? i : null)
        }}>
        {[0, 0.25, 0.5, 0.75, 1].map((t) => (
          <g key={t}>
            <line x1={LEFT} x2={width - 8} y1={y(max * t)} y2={y(max * t)} className={t ? 'grid' : 'axis'} />
            <text x={LEFT - 6} y={y(max * t) + 4} textAnchor="end">{format(max * t)}</text>
          </g>
        ))}
        {active && <rect x={LEFT + slot * hover} y={TOP} width={slot} height={plotH} className="hover-band" />}
        {type === 'bar' && data.map((d, i) => {
          let base = 0
          return series.map((s) => {
            const v = d[s.key] || 0
            if (!v) return null
            const top = y(base + v)
            const h = y(base) - top
            const gap = base && h > 3 ? 1.5 : 0
            base += v
            return <rect key={`${d.key}-${s.key}`} x={x(i) - barW / 2} y={top} width={barW} height={Math.max(h - gap, 0.5)} fill={s.color} rx={barW > 10 ? 5 : 1} />
          })
        })}
        {type === 'line' && series.map((s) => (
          <g key={s.key}>
            <polyline fill="none" stroke={s.color} strokeWidth="2" strokeLinejoin="round" strokeDasharray={s.dashed ? '6 5' : undefined}
              points={data.flatMap((d, i) => (d[s.key] == null ? [] : [`${x(i)},${y(d[s.key])}`])).join(' ')} />
            {data.map((d, i) => d[s.key] != null && (data.length <= 31 || i === hover) && <circle key={d.key} cx={x(i)} cy={y(d[s.key])} r="4" fill={s.color} className="dot" />)}
          </g>
        ))}
        {data.map((d, i) => i % every === 0 && <text key={d.key} x={x(i)} y={height - 6} textAnchor="middle">{d.label}</text>)}
      </svg>
      {active && (
        <div className="tooltip" style={x(hover) > width / 2 ? { right: width - x(hover) + 12 } : { left: x(hover) + 12 }}>
          <strong>{active.title ?? active.label}</strong>
          {series.map((s) => (active[s.key] == null && type === 'line' ? null : <div key={s.key}><span style={{ background: s.color }} />{s.label}<b>{format(active[s.key] || 0)}</b></div>))}
          {tooltipExtra && <div className="extra">{tooltipExtra(active)}</div>}
        </div>
      )}
    </div>
  )
}
