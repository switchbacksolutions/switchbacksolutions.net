const TO = "hello@switchbacksolutions.net";
const FROM = { email: "contact-form@switchbacksolutions.net", name: "Switchback contact form" };
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

const field = (form, key, max) => String(form.get(key) ?? "").trim().slice(0, max);

async function handleContact(request, env) {
  let form;
  try {
    form = await request.formData();
  } catch {
    return new Response("Bad request", { status: 400 });
  }
  if (form.get("bot-field")) return new Response("OK");

  const name = field(form, "name", 200).replace(/[\r\n]+/g, " ");
  const email = field(form, "email", 320);
  const message = field(form, "message", 10000);
  const track = form.get("track") ?? "";
  if (!name || !message || !EMAIL_RE.test(email) || !["", "trail", "public-spaces"].includes(track)) {
    return new Response("Missing or invalid fields", { status: 400 });
  }
  const trackLine = track ? `TrakCount site: ${track === "trail" ? "Trail organization" : "Public space"}\n` : "";

  try {
    await env.EMAIL.send({
      to: TO,
      from: FROM,
      replyTo: { email, name },
      subject: `Contact form: ${name}`,
      text: `Name: ${name}\nEmail: ${email}\n${trackLine}\n${message}`,
    });
  } catch (e) {
    console.error("contact send failed", e?.code, e?.message);
    return new Response("Send failed", { status: 502 });
  }
  return new Response("OK");
}

export default {
  fetch(request, env) {
    const url = new URL(request.url);
    if (url.hostname === "switchbacksolutions.net" || url.protocol === "http:") {
      url.hostname = "www.switchbacksolutions.net";
      url.protocol = "https:";
      return Response.redirect(url.toString(), 301);
    }
    if (request.method === "POST" && (url.pathname === "/contact" || url.pathname === "/contact/")) {
      return handleContact(request, env);
    }
    return env.ASSETS.fetch(request);
  },
};
