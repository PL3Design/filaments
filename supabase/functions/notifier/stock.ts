// Résumé de stock bas : mêmes règles que l'accueil de l'app (index.html : oSame, oNew, oFind, « À surveiller »).
export type Bobine = { id: string; brand?: string; mat?: string; color?: string; cv?: string; hex?: string; pct?: string | number };
export type Piece = { id: string; name?: string; unit?: string; qty?: string | number; low?: string | number };
export type Commande = Bobine & { st?: string };
export type Ligne = { id: string; texte: string };

const MARQUES: Record<string, string> = {};
["Bambu Lab", "Polymaker", "Elegoo", "Sunlu", "eSun", "Creality", "Prusament", "Overture", "Hatchbox", "Eryone", "Generic"]
  .forEach((b) => MARQUES[b.toLowerCase().replace(/[^a-z0-9]/g, "")] = b);
const marque = (b?: string) => {
  const t = String(b ?? "").trim();
  return MARQUES[t.toLowerCase().replace(/[^a-z0-9]/g, "")] || t;
};
const n = (v: unknown) => String(v ?? "").trim().toLowerCase();

export function pareil(a: Bobine, b: Bobine) {
  if (n(marque(a.brand)) !== n(marque(b.brand)) || n(a.mat) !== n(b.mat)) return false;
  return n(a.cv) && n(b.cv) ? n(a.cv) === n(b.cv) : n(a.color) === n(b.color) && (!!n(a.color) || n(a.hex) === n(b.hex));
}

const nb = (x: number) => String(Math.round(x * 10) / 10).replace(".", ",");

/** Bobines à 20 % ou moins, sans remplaçante neuve (98 % et plus) ni commande en route. */
export function bobinesBasses(S: Bobine[], O: Commande[]): Ligne[] {
  return S.filter((x) => x.pct != null && +x.pct <= 20)
    .filter((x) => !S.some((y) => y.id !== x.id && +(y.pct ?? 0) >= 98 && pareil(x, y)))
    .filter((x) => !O.some((o) => o.st === "cmd" && pareil(o, x)))
    .sort((a, b) => +a.pct! - +b.pct!)
    .map((x) => ({ id: x.id, texte: `${[marque(x.brand), x.mat, x.color].filter(Boolean).join(" ")} (${nb(+x.pct!)} %)` }));
}

export function piecesBasses(E: Piece[]): Ligne[] {
  return E.filter((e) => +(e.low ?? 0) > 0 && +(e.qty ?? 0) <= +e.low!)
    .map((e) => ({ id: e.id, texte: `${e.name || "Pièce"} (reste ${nb(+(e.qty ?? 0))})` }));
}

export const nouvelles = (L: Ligne[], vues: string[]) => L.filter((l) => !vues.includes(l.id));

export function messageStock(fil: Ligne[], elec: Ligne[]) {
  const t: string[] = [];
  if (fil.length) t.push(`${fil.length} bobine${fil.length > 1 ? "s" : ""}`);
  if (elec.length) t.push(`${elec.length} pièce${elec.length > 1 ? "s" : ""} électronique${elec.length > 1 ? "s" : ""}`);
  const L = [...fil, ...elec].map((l) => l.texte), reste = L.length - 5;
  return {
    titre: "Stock bas : " + t.join(" et "),
    corps: L.slice(0, 5).join("\n") + (reste > 0 ? `\net ${reste} autre${reste > 1 ? "s" : ""}` : ""),
    tag: "stock",
    lien: "n=stock",
  };
}
