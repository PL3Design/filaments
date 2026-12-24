// Texte des notifications.
export const HOTES = /^(fcm\.googleapis\.com|([a-z0-9-]+\.)*push\.services\.mozilla\.com|([a-z0-9-]+\.)*notify\.windows\.com|web\.push\.apple\.com)$/;

export type Demande = { type: string; imprimante?: string; tache?: string; erreur?: number; retard_min?: number };

export function nomTache(t?: string) {
  const s = String(t ?? "");
  const p = /_plate_(\d+)$/.exec(s);
  const n = s.replace(/_plate_\d+$/, "").replace(/_/g, " ").replace(/\s+/g, " ").trim().slice(0, 80);
  return (n || "Impression") + (p ? ` (plaque ${p[1]})` : "");
}

export function message(d: Demande) {
  if (d.type === "test") {
    return { titre: "Les notifications fonctionnent", corps: "Tu seras averti ici quand une impression se termine ou s’arrête.", tag: "test", lien: "" };
  }
  const k = String(d.imprimante ?? "").toLowerCase(), P = k.toUpperCase(), nom = nomTache(d.tache);
  const lien = `n=${d.type}&p=${encodeURIComponent(k)}&t=${encodeURIComponent(String(d.tache ?? ""))}`;
  const vieux = (d.retard_min ?? 0) >= 15 ? " Le pont était arrêté, ça date peut-être d’un moment." : "";
  if (d.type === "fini") {
    return { titre: `${P} : impression terminée`, corps: `${nom}. Touche pour la marquer imprimée.${vieux}`, tag: "imp-" + k, lien };
  }
  // 07xx8011 et 03008004 : plus de filament
  const e = Number(d.erreur) || 0;
  const vide = e === 0x03008004 || ((e >>> 24) === 0x07 && (e & 0xffff) === 0x8011);
  if (d.type === "pause") {
    return { titre: `${P} : en pause`, corps: `${nom}. ${vide ? "Il manque de filament." : "Va voir l’imprimante."}${vieux}`, tag: "imp-" + k, lien };
  }
  return { titre: `${P} : impression en échec`, corps: `${nom}. Va voir l’imprimante.${vieux}`, tag: "imp-" + k, lien };
}
