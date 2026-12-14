import { Component, type ErrorInfo, type ReactNode } from 'react';
import { AlertTriangle, RotateCcw } from 'lucide-react';

interface ErrorBoundaryProps {
  children: ReactNode;
}

interface ErrorBoundaryState {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends Component<ErrorBoundaryProps, ErrorBoundaryState> {
  constructor(props: ErrorBoundaryProps) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return {
      hasError: true,
      message: error?.message || 'An unexpected rendering error occurred.',
    };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('COGNIFY ErrorBoundary:', error, info);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="mx-auto my-12 max-w-xl rounded-2xl border border-red-500/35 bg-[#161619] p-6 text-sm">
          <div className="flex items-center gap-2.5 text-red-400">
            <AlertTriangle className="h-5 w-5 shrink-0" />
            <h2 className="font-display text-base font-semibold text-[#F5F5F5]">
              View encountered a problem
            </h2>
          </div>
          <p className="mt-2 text-xs text-[#A3A3AD]">{this.state.message}</p>
          <button
            type="button"
            onClick={() => this.setState({ hasError: false, message: '' })}
            className="mt-4 inline-flex items-center gap-1.5 rounded-xl bg-[#FFC93C] px-4 py-2 text-xs font-semibold text-[#0D0D0D] hover:bg-[#FFD60A]"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            Reload View
          </button>
        </div>
      );
    }
    return this.props.children;
  }
}
