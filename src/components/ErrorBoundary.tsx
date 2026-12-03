import { Component, type ReactNode } from 'react'

interface Props {
  fallback: ReactNode
  onError?: (e: unknown) => void
  children: ReactNode
}

/** Keeps the page alive if WebGL is unavailable or a scene throws. */
export class ErrorBoundary extends Component<Props, { failed: boolean }> {
  state = { failed: false }
  static getDerivedStateFromError() {
    return { failed: true }
  }
  componentDidCatch(error: unknown) {
    this.props.onError?.(error)
    console.warn('[NOEMA] scene fallback:', error)
  }
  render() {
    return this.state.failed ? this.props.fallback : this.props.children
  }
}
