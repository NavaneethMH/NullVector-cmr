import { ElementType, ReactNode } from 'react'
import { useInView } from '../../lib/motion'

interface RevealProps {
  children: ReactNode
  as?: ElementType
  className?: string
  // Stagger siblings by giving each a slightly bigger delay (in ms)
  delay?: number
}

// Fades and slides its content in the first time it scrolls into view.
// With reduced motion the CSS turns this into a plain, instant show.
export function Reveal({ children, as: Tag = 'div', className = '', delay = 0 }: RevealProps) {
  const { ref, inView } = useInView<HTMLElement>()
  return (
    <Tag
      ref={ref}
      className={`reveal ${inView ? 'is-in' : ''} ${className}`}
      style={delay ? { transitionDelay: `${delay}ms` } : undefined}
    >
      {children}
    </Tag>
  )
}
