import { isBot } from "isbot";
import { trackServerEvent } from "../lib/analytics";
import { sendPushover } from "../lib/pushover";

// Isolée en Netlify Function : le site est statique, les secrets restent serveur.
const CALL_URL = "https://meet.google.com/zri-nmgp-tqc";

type IgnoredReason = "bot" | "cross-site";

// Le seul appelant légitime est le fetch POST same-origin de /go/call
// (`utils/redirect.ts`). Les scanners appellent l'URL de la function en direct,
// les crawlers qui exécutent le JS s'annoncent dans leur User-Agent : ni l'un
// ni l'autre ne doit déclencher une notif Emergency.
function ignoredReason(request: Request): IgnoredReason | null {
  const userAgent = request.headers.get("user-agent");
  if (!userAgent || isBot(userAgent)) return "bot";

  const fetchSite = request.headers.get("sec-fetch-site");
  if (fetchSite) return fetchSite === "same-origin" ? null : "cross-site";

  // Navigateur sans Fetch Metadata (Safari < 16.4) : il envoie toujours Origin
  // sur un POST.
  const origin = request.headers.get("origin");
  return origin === new URL(request.url).origin ? null : "cross-site";
}

export default async (request: Request): Promise<Response> => {
  if (request.method !== "POST") {
    return new Response(null, { status: 405, headers: { Allow: "POST" } });
  }

  const reason = ignoredReason(request);
  if (reason) {
    // 204 muet : rien n'indique au bot qu'il a été filtré. Le log en garde la
    // trace côté Netlify.
    console.info(
      `notify-call ignoré (${reason}) — UA: ${request.headers.get("user-agent") ?? "∅"}`,
    );
    return new Response(null, { status: 204 });
  }

  const result = await sendPushover({
    title: "Quelqu'un essaye de me joindre",
    message: 'Quelqu\'un est passé par le lien "vincentbattez.dev/go/call"',
    url: CALL_URL,
    urlTitle: "Rejoindre l'appel",
    // Emergency pour passer le Ne pas déranger : répète toutes les 30 s, 5 min max.
    emergency: { retry: 30, expire: 300 },
  });

  if (result === "not-configured") {
    return new Response("Pushover config manquante", { status: 500 });
  }
  if (result === "failed") {
    return new Response("Pushover request failed", { status: 502 });
  }

  try {
    await trackServerEvent(
      "call_notification_sent",
      request.headers.get("x-posthog-distinct-id") ?? "anonymous",
      {
        source: "netlify_function",
        $session_id: request.headers.get("x-posthog-session-id"),
      },
    );
  } catch {
    // La notif est déjà partie : l'analytique ne doit pas casser la réponse.
  }

  return new Response(null, { status: 204 });
};
