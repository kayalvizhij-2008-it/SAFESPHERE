import { useState } from 'react'

export default function ZoneEditor({ frame, onSave }: { frame: string; onSave: (p: number[][]) => void }) {
  const [pts, setPts] = useState<number[][]>([])
  return (
    <div>
      <div className="relative inline-block cursor-crosshair" onClick={e => {
        const r = e.currentTarget.getBoundingClientRect()
        setPts([...pts, [(e.clientX - r.left) / r.width, (e.clientY - r.top) / r.height]])
      }}>
        <img src={frame} alt="Video frame for drawing a zone" className="block max-w-full" />
        <svg viewBox="0 0 1 1" preserveAspectRatio="none" className="absolute inset-0 h-full w-full">
          <polygon points={pts.map(p => p.join(',')).join(' ')} fill="rgba(220,53,69,.25)"
            stroke="#DC3545" vectorEffect="non-scaling-stroke" strokeWidth="2" />
        </svg>
      </div>
      <div className="mt-2 flex gap-2">
        <button onClick={() => setPts(pts.slice(0, -1))}>Undo</button>
        <button disabled={pts.length < 3} onClick={() => onSave(pts)}>Save zone</button>
      </div>
    </div>
  )
}
