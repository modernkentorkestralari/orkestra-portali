import React, { Component, ReactNode } from 'react';

interface Props {
  children: ReactNode;
}

interface State {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends Component<Props, State> {
  constructor(props: Props) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(error: Error): State {
    return { hasError: true, message: error.message || 'Beklenmeyen bir hata oluştu.' };
  }

  componentDidCatch(error: Error) {
    console.error('Uygulama hatası:', error);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen bg-[#06111B] text-[#F5EFE6] flex items-center justify-center p-6">
          <div className="max-w-lg w-full border border-[#D4AF6A]/40 bg-[#0B1C2C] p-8 text-center space-y-4">
            <h1 className="font-display text-2xl text-[#D4AF6A] tracking-wide">
              Bağlantı veya Yetki Hatası
            </h1>
            <p className="text-sm text-[#F5EFE6]/80 leading-relaxed">
              Katalog verileri yüklenirken bir sorun oluştu. Lütfen sayfayı yenileyin veya yönetici
              oturumunuzu kontrol edin.
            </p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="px-6 py-2.5 bg-[#D4AF6A] text-[#06111B] text-sm font-semibold hover:bg-[#E5C585] transition-colors cursor-pointer"
            >
              Sayfayı Yenile
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}
