import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { trackServerEvent } from "./analytics";
import { sendPushover } from "./pushover";
import notifyCall from "../functions/notify-call.mts";

vi.mock("./analytics", () => ({ trackServerEvent: vi.fn() }));

const fetchMock = vi.fn<typeof fetch>();

function sentBody(): URLSearchParams {
  const init = fetchMock.mock.calls[0]?.[1];
  return init?.body as URLSearchParams;
}

const BROWSER_UA =
  "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1";

// Le fetch keepalive de /go/call tel qu'un navigateur l'envoie.
function callRequest(headers: Record<string, string> = {}, method = "POST") {
  return new Request("https://x.test/.netlify/functions/notify-call", {
    method,
    headers: {
      "user-agent": BROWSER_UA,
      "sec-fetch-site": "same-origin",
      origin: "https://x.test",
      ...headers,
    },
  });
}

beforeEach(() => {
  vi.stubEnv("PUSHOVER_APP_TOKEN", "app-token");
  vi.stubEnv("PUSHOVER_USER_KEY", "user-key");
  vi.stubGlobal("fetch", fetchMock);
});

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  vi.clearAllMocks();
});

describe("notify-call", () => {
  it("envoie la notif /go/call en Emergency, répétée toutes les 30 s pendant 5 min", async () => {
    fetchMock.mockResolvedValue(new Response(null, { status: 200 }));

    const response = await notifyCall(callRequest());

    expect(response.status).toBe(204);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(sentBody().get("priority")).toBe("2");
    expect(sentBody().get("retry")).toBe("30");
    expect(sentBody().get("expire")).toBe("300");
    expect(trackServerEvent).toHaveBeenCalledOnce();
  });

  it("signale un refus de Pushover sans renvoyer de notif normale ni d'analytique", async () => {
    fetchMock.mockResolvedValue(new Response(null, { status: 400 }));

    const response = await notifyCall(callRequest());

    expect(response.status).toBe(502);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(trackServerEvent).not.toHaveBeenCalled();
  });

  it("accepte un navigateur sans Fetch Metadata dont l'Origin est le site", async () => {
    fetchMock.mockResolvedValue(new Response(null, { status: 200 }));
    const request = callRequest();
    request.headers.delete("sec-fetch-site");

    await notifyCall(request);

    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("refuse une autre méthode que POST sans notifier", async () => {
    const response = await notifyCall(callRequest({}, "GET"));

    expect(response.status).toBe(405);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  describe("ignore sans notifier", () => {
    beforeEach(() => {
      vi.spyOn(console, "info").mockImplementation(() => {});
    });

    it.each([
      [
        "un crawler qui exécute le JS",
        {
          "user-agent":
            "Mozilla/5.0 (Linux; Android 6.0.1; Nexus 5X Build/MMB29P) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)",
        },
      ],
      [
        "un navigateur headless",
        { "user-agent": "Mozilla/5.0 HeadlessChrome/131.0.0.0" },
      ],
      ["un script", { "user-agent": "curl/8.7.1" }],
      ["une requête sans User-Agent", { "user-agent": "" }],
      ["un appel venu d'un autre site", { "sec-fetch-site": "cross-site" }],
      ["un appel direct à l'URL de la function", { "sec-fetch-site": "none" }],
    ])("%s", async (_, headers) => {
      const response = await notifyCall(callRequest(headers));

      expect(response.status).toBe(204);
      expect(fetchMock).not.toHaveBeenCalled();
      expect(trackServerEvent).not.toHaveBeenCalled();
    });

    it("un client sans Fetch Metadata ni Origin", async () => {
      const request = callRequest();
      request.headers.delete("sec-fetch-site");
      request.headers.delete("origin");

      await notifyCall(request);

      expect(fetchMock).not.toHaveBeenCalled();
    });

    it("un client sans Fetch Metadata dont l'Origin est un autre site", async () => {
      const request = callRequest({ origin: "https://evil.test" });
      request.headers.delete("sec-fetch-site");

      await notifyCall(request);

      expect(fetchMock).not.toHaveBeenCalled();
    });
  });
});

describe("sendPushover", () => {
  it("garde le niveau normal quand emergency est absent", async () => {
    fetchMock.mockResolvedValue(new Response(null, { status: 200 }));

    await sendPushover({ title: "t", message: "m" });

    expect(sentBody().has("priority")).toBe(false);
    expect(sentBody().has("retry")).toBe(false);
    expect(sentBody().has("expire")).toBe(false);
  });
});
