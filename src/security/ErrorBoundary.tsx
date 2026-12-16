import React from 'react';
import {
  attemptControlledChunkReload,
  clearControlledReloadAttempt,
  isDynamicImportError,
  purgeStaleServiceWorkerCaches,
} from '../utils/lazyImport';

interface ErrorBoundaryState {
  hasError: boolean;
  message: string;
  isDynamicModuleFailure: boolean;
  isReloading: boolean;
}

export class AppErrorBoundary extends React.Component<
  { children: React.ReactNode },
  ErrorBoundaryState
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = {
      hasError: false,
      message: '',
      isDynamicModuleFailure: false,
      isReloading: false,
    };
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return {
      hasError: true,
      message: error.message || 'Ocorreu um erro inesperado na aplicação.',
      isDynamicModuleFailure: isDynamicImportError(error),
      isReloading: false,
    };
  }

  override componentDidCatch(error: Error, info: React.ErrorInfo): void {
    console.error('VASS-ACESSÓRIOS Boundary:', error, info);
    if (isDynamicImportError(error)) {
      void attemptControlledChunkReload();
    }
  }

  private handleManualReload = async (): Promise<void> => {
    this.setState({ isReloading: true });
    clearControlledReloadAttempt();
    await Promise.race([
      purgeStaleServiceWorkerCaches(),
      new Promise<void>((resolve) => setTimeout(resolve, 1200)),
    ]);
    window.location.reload();
  };

  private handleGoHome = async (): Promise<void> => {
    this.setState({ isReloading: true });
    clearControlledReloadAttempt();
    await Promise.race([
      purgeStaleServiceWorkerCaches(),
      new Promise<void>((resolve) => setTimeout(resolve, 1200)),
    ]);
    window.location.assign('/');
  };

  override render() {
    if (this.state.hasError) {
      let friendly = this.state.message;
      if (this.state.isDynamicModuleFailure) {
        friendly =
          'A boutique recebeu uma atualização ou a ligação foi interrompida durante o carregamento desta página. Toque no botão abaixo para continuar com a versão mais recente.';
      } else if (friendly.startsWith('{') && friendly.includes('operationType')) {
        friendly =
          'Permissão insuficiente ou falha de ligação ao consultar os dados da boutique. Verifique a sua sessão e tente novamente.';
      }

      const showHomeFallback =
        typeof window !== 'undefined' && window.location.pathname !== '/';

      return (
        <div className="min-h-screen bg-[#FAF5EF] text-[#11100F] flex items-center justify-center p-4 sm:p-6">
          <div className="max-w-md w-full overflow-hidden bg-white border border-[#EBD5C1] rounded-2xl p-6 sm:p-8 text-center shadow-sm">
            <p className="text-xs uppercase tracking-[0.2em] text-[#C49343] font-semibold mb-3">
              VASS-ACESSÓRIOS
            </p>
            <h1 className="font-display text-2xl font-semibold mb-3">
              Algo interrompeu a navegação
            </h1>
            <p className="text-sm text-[#50382D] leading-relaxed mb-6 break-words">
              {friendly}
            </p>
            <div className="flex flex-col gap-2.5">
              <button
                type="button"
                disabled={this.state.isReloading}
                onClick={() => {
                  void this.handleManualReload();
                }}
                className="w-full px-6 py-2.5 rounded-lg bg-[#11100F] text-white text-sm font-medium hover:bg-[#50382D] transition-colors disabled:opacity-60"
              >
                {this.state.isReloading ? 'A atualizar boutique...' : 'Recarregar Boutique'}
              </button>
              {showHomeFallback && (
                <button
                  type="button"
                  disabled={this.state.isReloading}
                  onClick={() => {
                    void this.handleGoHome();
                  }}
                  className="w-full px-6 py-2.5 rounded-lg border border-[#EBD5C1] bg-[#FAF5EF] text-[#11100F] text-sm font-medium hover:border-[#C49343] transition-colors disabled:opacity-60"
                >
                  Voltar ao Início
                </button>
              )}
            </div>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
