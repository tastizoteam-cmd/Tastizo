// CSS-only AnimatedPage - no GSAP dependency
import { useEffect, useRef } from "react"

export default function AnimatedPage({ children, className = "" }) {
  const containerRef = useRef(null)

  useEffect(() => {
    const container = containerRef.current
    if (!container) return

    // Keep entrance animation lightweight and remove transform afterwards.
    // Persistent transform breaks descendants that use position: fixed.
    container.style.opacity = '0.94'
    container.style.transition = 'opacity 140ms ease-out'

    // Trigger animation on next frame
    requestAnimationFrame(() => {
      container.style.opacity = '1'
    })

    const cleanupTimer = window.setTimeout(() => {
      container.style.transition = ''
    }, 160)

    return () => {
      window.clearTimeout(cleanupTimer)
    }
  }, [])

  return (
    <div ref={containerRef} className={`${className}  md:pb-0`}>
      {children}
    </div>
  )
}
