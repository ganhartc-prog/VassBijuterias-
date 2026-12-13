import React from 'react';

interface ErrorBoundaryState {
  hasError: boolean;
  message: string;
}

export class AppErrorBoundary extends React.Component<
  { children: React.ReactNode },
  ErrorBoundaryState
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return {
      hasError: true,
      message: error.message || 'Ocorreu um erro inesperado na aplicação.',
    };
  }

  override componentDidCatch(error: Error, info: React.ErrorInfo): void {
    console.error('VASS-ACESSÓRIOS Boundary:', error, info);
  }

  override render() {
    if (this.state.hasError) {
      let friendly = this.state.message;
      if (friendly.startsWith('{') && friendly.includes('operationType')) {
        friendly =
          'Permissão insuficiente ou falha de ligação ao consultar os dados da boutique. Verifique a sua sessão e tente novamente.';
      }
      return (
        <div className="min-h-screen bg-[#FAF5EF] text-[#11100F] flex items-center justify-center p-6">
          <div className="max-w-md w-full bg-white border border-[#EBD5C1] rounded-2xl p-8 text-center shadow-sm">
            <p className="text-xs uppercase tracking-[0.2em] text-[#C49343] font-semibold mb-3">
              VASS-ACESSÓRIOS
            </p>
            <h1 className="font-display text-2xl font-semibold mb-3">
              Algo interrompeu a navegação
            </h1>
            <p className="text-sm text-[#50382D] leading-relaxed mb-6">{friendly}</p>
            <button
              type="button"
              onClick={() => {
                this.setState({ hasError: false, message: '' });
                window.location.reload();
              }}
              className="px-6 py-2.5 rounded-lg bg-[#11100F] text-white text-sm font-medium hover:bg-[#50382D] transition-colors"
            >
              Recarregar Boutique
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
