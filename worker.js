const TO = "hello@switchbacksolutions.net";
const FROM = { email: "contact-form@switchbacksolutions.net", name: "Switchback contact form" };
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const PATH_RE = /^\/[^\s\p{Cc}]{0,199}$/u;
const SITEVERIFY_URL = "https://challenges.cloudflare.com/turnstile/v0/siteverify";
const SECRET_ERRORS = ["missing-input-secret", "invalid-input-secret"];
const FORM_HOSTNAME = "www.switchbacksolutions.net";

const field = (form, key, max) => String(form.get(key) ?? "").trim().slice(0, max);

async function checkTurnstile(request, env, token) {
  if (!token) return "failed";
  if (!env.TURNSTILE_SECRET_KEY) {
    console.error("turnstile misconfigured");
    return "unavailable";
  }
  const body = new URLSearchParams({ secret: env.TURNSTILE_SECRET_KEY, response: token });
  const ip = request.headers.get("CF-Connecting-IP");
  if (ip) body.set("remoteip", ip);

  try {
    const res = await fetch(SITEVERIFY_URL, { method: "POST", body, signal: AbortSignal.timeout(5000) });
    const result = await res.json();
    const codes = result["error-codes"] ?? [];
    if (res.status >= 500 || codes.includes("internal-error")) throw new Error("siteverify error");
    if (codes.some((code) => SECRET_ERRORS.includes(code))) {
      console.error("turnstile misconfigured");
      return "unavailable";
    }
    if (result.success === true && result.hostname === FORM_HOSTNAME) return "passed";
    console.warn("turnstile rejected", codes.join(",") || "hostname");
    return "failed";
  } catch {
    console.error("turnstile unavailable");
    return "unavailable";
  }
}

async function recordLead(env, lead) {
  try {
    const result = await env.CRM.recordLead(lead);
    if (!result.ok) console.error("lead record failed", result.error.code);
  } catch (e) {
    console.error("lead record failed", e?.code ?? "exception");
  }
}

async function handleContact(request, env, ctx) {
  let form;
  try {
    form = await request.formData();
  } catch {
    return new Response("Bad request", { status: 400 });
  }
  if (form.get("bot-field")) return new Response("OK");

  const name = field(form, "name", 200).replace(/[\p{Cc}\u2028\u2029]+/gu, " ").trim();
  const email = field(form, "email", 320);
  const message = field(form, "message", 10000);
  const track = form.get("track") ?? "";
  if (!name || !message || !EMAIL_RE.test(email) || !["", "trail", "public-spaces"].includes(track)) {
    return new Response("Missing or invalid fields", { status: 400 });
  }
  const trackLine = track ? `TrakCount site: ${track === "trail" ? "Trail organization" : "Public space"}\n` : "";

  const check = await checkTurnstile(request, env, field(form, "cf-turnstile-response", 2048));
  if (check === "failed") {
    return new Response(`Verification failed. Please go back and try again, or email ${TO}.`, { status: 403 });
  }

  let response = new Response("OK");
  try {
    await env.EMAIL.send({
      to: TO,
      from: FROM,
      replyTo: { email, name },
      subject: `Contact form: ${name}`,
      text: `Name: ${name}\nEmail: ${email}\n${trackLine}\n${message}`,
    });
  } catch (e) {
    console.error("contact send failed", e?.code);
    response = new Response("Send failed", { status: 502 });
  }

  if (check === "passed") {
    const submissionId = field(form, "submissionId", 100);
    const entryPage = field(form, "entryPage", 2000).split(/[?#]/)[0];
    ctx.waitUntil(recordLead(env, {
      contractVersion: 1,
      submissionId: UUID_RE.test(submissionId) ? submissionId : crypto.randomUUID(),
      submittedAt: new Date().toISOString(),
      intent: track || form.get("about") === "trakcount" ? "trakcount" : "other",
      entryPage: PATH_RE.test(entryPage) ? entryPage : "/contact",
      name,
      email,
      message: (trackLine + message).replace(/[^\P{Cc}\t\r\n]/gu, "").slice(0, 10000),
    }));
  }
  return response;
}

export default {
  fetch(request, env, ctx) {
    const url = new URL(request.url);
    if (url.hostname === "switchbacksolutions.net" || url.protocol === "http:") {
      url.hostname = "www.switchbacksolutions.net";
      url.protocol = "https:";
      return Response.redirect(url.toString(), 301);
    }
    if (request.method === "POST" && (url.pathname === "/contact" || url.pathname === "/contact/")) {
      return handleContact(request, env, ctx);
    }
    return env.ASSETS.fetch(request);
  },
};
