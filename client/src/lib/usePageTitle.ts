import { useEffect } from 'react'

/** Sets document.title as "<page> · CS Timer" (announced by screen readers on navigation). */
export function usePageTitle(title: string) {
  useEffect(() => {
    document.title = title ? `${title} · CS Timer` : 'CS Timer: speedcubing timer'
  }, [title])
}
