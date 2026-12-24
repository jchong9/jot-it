import { Component, type ReactNode } from 'react'

/** Without this, one mistake in the app would leave an empty page. */
export class Failure extends Component<{ children: ReactNode }, { message: string | null }> {
  state = { message: null as string | null }
  static getDerivedStateFromError(e: Error) { return { message: e.message } }
  render() {
    if (this.state.message === null) return this.props.children
    return (
      <div className="empty" role="alert">
        <h1>Something went wrong</h1>
        <p>Your saved notes are not affected. Reload to carry on.</p>
        <button className="primary" onClick={() => location.reload()}>Reload</button>
        <p className="hint">{this.state.message}</p>
      </div>
    )
  }
}
