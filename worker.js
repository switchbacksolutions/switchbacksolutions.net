export default {
  fetch(request, env) {
    const url = new URL(request.url);
    if (url.hostname === "switchbacksolutions.net") {
      url.hostname = "www.switchbacksolutions.net";
      url.protocol = "https:";
      return Response.redirect(url.toString(), 301);
    }
    return env.ASSETS.fetch(request);
  },
};
