"use client"

import { useEffect, useRef, useState, type ReactNode } from "react"
import { Box } from "@chakra-ui/react"

/**
 * Mounts its children only once the placeholder is near the viewport, so a long page does not fire
 * every panel's requests on open (FF-18). Once mounted it stays mounted.
 */
export function LazyPanel({ children, minHeight = 160 }: { children: ReactNode; minHeight?: number }) {
  const ref = useRef<HTMLDivElement>(null)
  const [visible, setVisible] = useState(false)

  useEffect(() => {
    const el = ref.current
    if (!el) return
    if (typeof IntersectionObserver === "undefined") { const t = setTimeout(() => setVisible(true), 0); return () => clearTimeout(t) }
    const io = new IntersectionObserver((entries) => {
      if (entries.some((e) => e.isIntersecting)) { setVisible(true); io.disconnect() }
    }, { rootMargin: "600px 0px" })
    io.observe(el)
    return () => io.disconnect()
  }, [])

  if (visible) return <>{children}</>
  return <Box ref={ref} minH={`${minHeight}px`} aria-hidden />
}
