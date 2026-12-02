import type { Lugar } from "./contrato";

/* O Google Places para a gaveta da página inicial: de um sítio escolhido tira-se o texto, o placeId, as coordenadas, o concelho
   (administrative_area_level_2) e se é um aeroporto. As pastilhas (Aeroporto, Cascais, Sintra) procuram o sítio no Google.
   IMPORTANTE (erro de 01/12/2026 em produção): o PlacesService escreve as atribuições DENTRO do elemento que recebe — nunca um
   elemento do React; usa-se um <div> solto, fora da página. Qualquer falha devolve null (a gaveta mostra «Não conseguimos
   confirmar esta morada»), nunca uma exceção. */

export interface SitioGoogle {
  place_id?: string;
  name?: string;
  formatted_address?: string;
  types?: string[];
  geometry?: { location?: { lat: () => number; lng: () => number } };
  address_components?: { long_name: string; types: string[] }[];
}

export interface Escolha {
  lugar: Lugar;
  aeroporto: boolean;
}

/** O Aeroporto de Lisboa pelo nome (Aeroporto de Lisboa, Lisbon Airport, Humberto Delgado, LIS) ou pelas coordenadas
    (até 2,5 km do terminal). Os outros aeroportos (Porto, Faro…) vêm pelo tipo «airport» do Google. */
const LIS = { lat: 38.7742, lng: -9.1342 };
const NOME_AEROPORTO = /aeroporto de lisboa|lisbon airport|humberto delgado|aeropuerto de lisboa|a[ée]roport de lisbonne|aeroporto di lisbona/i;
const CODIGO_LIS = /(^|[^A-Za-z])LIS([^A-Za-z]|$)/; // só «LIS» em maiúsculas e isolado (nunca «Lisboa»)
export function ehAeroporto(texto: string, lat?: number, lng?: number): boolean {
  const t = String(texto || "");
  if (NOME_AEROPORTO.test(t) || CODIGO_LIS.test(t)) return true;
  if (typeof lat !== "number" || typeof lng !== "number" || !isFinite(lat) || !isFinite(lng)) return false;
  const kmLat = (lat - LIS.lat) * 111.32;
  const kmLng = (lng - LIS.lng) * 111.32 * Math.cos((LIS.lat * Math.PI) / 180);
  return Math.hypot(kmLat, kmLng) <= 2.5;
}

/** Os campos a pedir ao Google (Autocomplete e getDetails). */
export const CAMPOS_GOOGLE = ["place_id", "geometry", "address_components", "types", "name", "formatted_address"];

/** De um sítio do Google para o lugar do contrato. null se faltar o placeId ou as coordenadas. */
export function escolhaDoSitio(s: SitioGoogle | null | undefined, texto: string): Escolha | null {
  try {
    const loc = s?.geometry?.location;
    const lat = loc ? Number(loc.lat()) : NaN;
    const lng = loc ? Number(loc.lng()) : NaN;
    const placeId = String(s?.place_id || "");
    if (!placeId || !isFinite(lat) || !isFinite(lng)) return null;
    const comp = (tipo: string) => s?.address_components?.find((c) => c.types?.includes(tipo))?.long_name || "";
    const concelho = comp("administrative_area_level_2");
    const freguesia = comp("administrative_area_level_3");
    const localidade = comp("locality");
    const t = String(texto || s?.name || s?.formatted_address || "").trim();
    return {
      lugar: { texto: t, placeId, lat, lng, ...(concelho ? { concelho } : {}), ...(freguesia ? { freguesia } : {}), ...(localidade ? { localidade } : {}) },
      aeroporto: !!s?.types?.includes("airport") || ehAeroporto(`${t} ${s?.name || ""} ${s?.formatted_address || ""}`, lat, lng),
    };
  } catch {
    return null;
  }
}

interface Places {
  AutocompleteService: new () => {
    getPlacePredictions: (r: Record<string, unknown>, cb: (p: { place_id: string; description: string }[] | null, estado: string) => void) => void;
  };
  PlacesService: new (el: HTMLElement) => {
    getDetails: (r: Record<string, unknown>, cb: (d: SitioGoogle | null, estado: string) => void) => void;
  };
}
const places = (): Places | undefined => (window as unknown as { google?: { maps?: { places?: Places } } }).google?.maps?.places;

let atribuicoes: HTMLDivElement | null = null; // fora da árvore do React

/** Procura um sítio pelo texto (as pastilhas da gaveta). Resolve null em qualquer falha ou ao fim de 10 s. */
export function procurarSitio(consulta: string, texto: string): Promise<Escolha | null> {
  return new Promise((resolver) => {
    const P = places();
    if (!P) return resolver(null);
    const limite = setTimeout(() => resolver(null), 10_000);
    const fim = (e: Escolha | null) => {
      clearTimeout(limite);
      resolver(e);
    };
    try {
      new P.AutocompleteService().getPlacePredictions({ input: consulta, componentRestrictions: { country: "pt" } }, (p, estado) => {
        const id = estado === "OK" && p?.[0]?.place_id;
        if (!id) return fim(null);
        try {
          if (!atribuicoes) atribuicoes = document.createElement("div");
          new P.PlacesService(atribuicoes).getDetails({ placeId: id, fields: CAMPOS_GOOGLE }, (d, e2) => fim(e2 === "OK" ? escolhaDoSitio(d, texto) : null));
        } catch {
          fim(null);
        }
      });
    } catch {
      fim(null);
    }
  });
}
