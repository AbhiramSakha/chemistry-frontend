import { Component } from "react";

// A crash inside one tool shows a recoverable message instead of a blank page.
export default class ErrorBoundary extends Component {
  state = { error: null };

  static getDerivedStateFromError(error) { return { error }; }

  componentDidCatch(error, info) { console.error("Tool crashed:", error, info); }

  render() {
    if (!this.state.error) return this.props.children;
    return (
      <div className="crash">
        <h2>This tool hit a problem</h2>
        <p>{this.state.error.message || "Something unexpected happened."}</p>
        <button className="btn-primary" onClick={() => this.setState({ error: null })}>Try again</button>
      </div>
    );
  }
}