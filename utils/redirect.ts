import { seo } from "../config/seo";
import { vcardPath } from "../config/vcard";

export const lookupTable = {
  source: {
    sem: "signature_email",
    lk: "linkedin",
    cd: "calendrier_description",
    mp: "message_prive",
    pf: "portfolio",
    qr: "qr_code",
    cv: "cv",
    gh: "github",
  },
  redirectId: {
    recommandation:
      "https://www.linkedin.com/in/vincentbattez/details/recommendations/edit/write/?profileUrn=urn%3Ali%3Afsd_profile%3AACoAABx8RLABL3SOZC3R86qDOhYgJZwNmmSBKWY",
    entretien: "https://hub.flexibits.com/openings/vincentbattez/entretien/",
    call: "https://meet.google.com/zri-nmgp-tqc",
    envoyer_message: "https://www.linkedin.com/messaging/thread/new/",
    linkedin: "https://www.linkedin.com/in/vincentbattez/",
    github: "https://github.com/vincentbattez/",
    cv: "https://drive.google.com/file/d/0B_qtZh6a-s4cVTFkMU42bU9LTU0/view?resourcekey=0-77krpT-fBdI0BbSikISLBQ",
    mail: "mailto:vincentbattez",
    "get-contact": vcardPath,
  },
};

const redirectLabel = {
  recommandation: "l'espace recommandation LinkedIn",
  entretien: "la prise de rendez-vous",
  call: "votre appel visio",
  envoyer_message: "votre messagerie LinkedIn",
  linkedin: "mon profil LinkedIn",
  github: "mon GitHub",
  cv: "mon CV",
  mail: "votre messagerie",
  "get-contact": "ma fiche contact",
} as const;

const defaultRedirectLabel = "votre destination";

export function getRedirectLabel(redirectId: string): string {
  return (
    redirectLabel[redirectId as keyof typeof redirectLabel] ??
    defaultRedirectLabel
  );
}

const who = `${seo.author.name}, ${seo.jobTitle} freelance`;

const redirectMeta = {
  recommandation: {
    title: `Recommander ${seo.author.name} sur LinkedIn`,
    description: `Rédigez une recommandation LinkedIn pour ${who}.`,
  },
  entretien: {
    title: `Planifier un entretien avec ${seo.author.name}`,
    description: `Réservez un créneau d'entretien avec ${who}.`,
  },
  call: {
    title: `Réserver un appel visio avec ${seo.author.name}`,
    description: `Planifiez un appel visio avec ${who}.`,
  },
  envoyer_message: {
    title: `Envoyer un message à ${seo.author.name}`,
    description: `Contactez ${seo.author.name} sur LinkedIn, ${seo.jobTitle} freelance.`,
  },
  linkedin: {
    title: `${seo.author.name} sur LinkedIn`,
    description: `Le parcours professionnel de ${who}.`,
  },
  github: {
    title: `${seo.author.name} sur GitHub`,
    description: `Le code et les projets open source de ${who}.`,
  },
  cv: {
    title: `CV de ${seo.author.name}`,
    description: `Le CV de ${who}.`,
  },
  mail: {
    title: `Écrire à ${seo.author.name}`,
    description: `Envoyez un email à ${who}.`,
  },
  "get-contact": {
    title: `Enregistrer le contact de ${seo.author.name}`,
    description: `Ajoutez ${who} à vos contacts.`,
  },
} as const;

export type RedirectMeta = { title: string; description: string };

export function getRedirectMeta(redirectId: string): RedirectMeta | undefined {
  return redirectMeta[redirectId as keyof typeof redirectMeta];
}

// Cible téléchargée, pas une page : l'onglet survit au replace() et se ferme.
const downloadRedirectIds = new Set<string>(["get-contact"]);

export function isDownloadRedirect(redirectId: string): boolean {
  return downloadRedirectIds.has(redirectId);
}

// Côté client (site statique). keepalive : la requête survit au replace() suivant.
// `navigator.webdriver` trahit un navigateur piloté (Puppeteer, Playwright),
// même sous un User-Agent ordinaire que la function laisserait passer.
export function notifyCall(redirectId: string): void {
  if (redirectId !== "call" || !import.meta.client || navigator.webdriver) {
    return;
  }

  fetch("/.netlify/functions/notify-call", {
    method: "POST",
    keepalive: true,
  }).catch(() => {});
}

export function injectUtmSourceInUrl(source: string, baseUrl: string): string {
  const utmUrlRedirect = new URL(baseUrl);
  utmUrlRedirect.searchParams.append("utm_source", source);
  return utmUrlRedirect.toString();
}
