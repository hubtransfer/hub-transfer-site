// As cópias das provas de no-show que o telemóvel guarda (NoShowModal: hub_noshow_<viagem>_<dia>), com fotos e o nome do cliente.
// 23/12: as que o servidor JÁ recebeu apagam-se ao sair da conta e quando falta espaço para os passos. As que não chegaram ao
// servidor são a única cópia que existe: nunca se apagam sozinhas.
export function apagarProvasJaEnviadas(): void {
  try {
    for (const k of Object.keys(localStorage)) {
      if (!k.startsWith("hub_noshow_")) continue;
      try { if ((JSON.parse(localStorage.getItem(k) || "{}") as { enviada?: unknown }).enviada === true) localStorage.removeItem(k); } catch { /* */ }
    }
  } catch { /* */ }
}
