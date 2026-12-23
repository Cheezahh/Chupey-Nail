"use client";

import { useEffect, useRef, type ReactNode } from "react";

/**
 * Fades + lifts children into view once when they enter the viewport.
 * `eager` is for above-the-fold content: a CSS-only entrance, so it paints without waiting for JS.
 */
export function Reveal({
  children,
  className = "",
  delay = 0,
  as: Tag = "div",
  eager = false,
}: {
  children: ReactNode;
  className?: string;
  delay?: number;
  as?: "div" | "li";
  eager?: boolean;
}) {
  const ref = useRef<HTMLElement | null>(null);
  useEffect(() => {
    const el = ref.current;
    if (!el || eager) return;
    // Above the fold on mount: show now rather than waiting for the observer,
    // so nothing sits invisible if it fired before hydration or never crosses the threshold.
    if (el.getBoundingClientRect().top < window.innerHeight) {
      el.classList.add("is-visible");
      return;
    }
    const io = new IntersectionObserver(
      ([e]) => {
        if (e.isIntersecting) {
          el.classList.add("is-visible");
          io.disconnect();
        }
      },
      { threshold: 0.12 },
    );
    io.observe(el);
    return () => io.disconnect();
  }, [eager]);
  return (
    <Tag
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      ref={ref as any}
      className={`${eager ? "reveal-eager" : "reveal"} ${className}`}
      style={eager ? { animationDelay: `${delay}ms` } : { transitionDelay: `${delay}ms` }}
    >
      {children}
    </Tag>
  );
}
