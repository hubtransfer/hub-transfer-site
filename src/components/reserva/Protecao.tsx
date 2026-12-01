"use client";

import { Component, type ReactNode } from "react";

/* Proteção de uma parte da /reserva: se essa parte rebentar (ex.: um script de terceiros como o Google mexe no que o React
   desenhou), mostra o «plano B» em vez de deitar a página abaixo. «Tentar outra vez» volta a desenhar a parte do zero. */

export default class Protecao extends Component<
  { children: ReactNode; planoB: (tentarDeNovo: () => void) => ReactNode; onErro?: () => void },
  { erro: boolean; volta: number }
> {
  state = { erro: false, volta: 0 };

  static getDerivedStateFromError() {
    return { erro: true };
  }

  componentDidCatch(e: unknown) {
    console.error("[reserva] parte da página recuperada:", e instanceof Error ? e.message : e);
    this.props.onErro?.();
  }

  tentarDeNovo = () => this.setState((s) => ({ erro: false, volta: s.volta + 1 }));

  render() {
    if (this.state.erro) return this.props.planoB(this.tentarDeNovo);
    return <div key={this.state.volta}>{this.props.children}</div>;
  }
}
