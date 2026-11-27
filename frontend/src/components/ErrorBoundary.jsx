import { Component } from "react";

/**
 * Catches render errors in the page area so a single bad component cannot
 * blank the whole storefront. The header, footer and cart stay usable.
 */
export default class ErrorBoundary extends Component {
  state = { error: null };

  static getDerivedStateFromError(error) {
    return { error };
  }

  componentDidCatch(error, info) {
    console.error("Unhandled UI error", error, info);
  }

  render() {
    if (!this.state.error) return this.props.children;
    return (
      <div className="state state-error" role="alert">
        <h2 className="state-title">Something went wrong</h2>
        <p>Please reload the page. Your cart is saved on this device.</p>
        <button type="button" className="btn btn-secondary" onClick={() => window.location.reload()}>
          Reload page
        </button>
      </div>
    );
  }
}
