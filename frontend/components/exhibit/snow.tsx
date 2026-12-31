'use client'

import { useEffect, useRef } from 'react'

// Flat white dots drifting down behind the hero. Off screen, in a hidden tab and under reduced motion it stands still.
export function Snow({ className }: { className?: string }) {
  const ref = useRef<HTMLCanvasElement>(null)
  useEffect(() => {
    const canvas = ref.current
    const ctx = canvas?.getContext('2d')
    if (!canvas || !ctx) return
    const still = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    let w = 0, h = 0, frame = 0, last = 0
    let flakes: { x: number; y: number; r: number; v: number; phase: number }[] = []

    function draw(now: number) {
      ctx!.clearRect(0, 0, w, h)
      ctx!.fillStyle = 'white'
      for (const f of flakes) {
        ctx!.beginPath()
        ctx!.arc(f.x + Math.sin(now / 1800 + f.phase) * 12, f.y, f.r, 0, Math.PI * 2)
        ctx!.fill()
      }
    }
    function tick(now: number) {
      const dt = Math.min(50, now - last) / 1000
      last = now
      for (const f of flakes) {
        f.y += f.v * dt
        if (f.y > h + 8) { f.y = -8; f.x = Math.random() * w }
      }
      draw(now)
      frame = requestAnimationFrame(tick)
    }
    function size() {
      const dpr = Math.min(2, window.devicePixelRatio || 1)
      w = canvas!.clientWidth
      h = canvas!.clientHeight
      canvas!.width = w * dpr
      canvas!.height = h * dpr
      ctx!.setTransform(dpr, 0, 0, dpr, 0, 0)
      flakes = Array.from({ length: Math.min(90, Math.round((w * h) / 11000)) }, () => {
        const r = 1.5 + Math.random() ** 2 * 4.5
        return { x: Math.random() * w, y: Math.random() * h, r, v: 14 + r * 9, phase: Math.random() * 6 }
      })
      draw(0)
    }
    size()
    const resized = new ResizeObserver(size)
    resized.observe(canvas)
    const seen = new IntersectionObserver(([e]) => {
      cancelAnimationFrame(frame)
      if (e.isIntersecting && !still) frame = requestAnimationFrame((now) => { last = now; tick(now) })
    })
    seen.observe(canvas)
    return () => { cancelAnimationFrame(frame); resized.disconnect(); seen.disconnect() }
  }, [])
  return <canvas ref={ref} aria-hidden className={className} />
}
