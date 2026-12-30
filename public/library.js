// Normalise only public, explicitly selected links. Never resolve redirects.
export function item(app, raw) {
  let value = raw.trim(),
    path = value;
  if (/^https:/i.test(value)) {
    try {
      const u = new URL(value);
      const hosts = {
        tiktok: ["www.tiktok.com", "tiktok.com"],
        x: ["x.com", "www.x.com", "twitter.com", "www.twitter.com"],
        instagram: ["www.instagram.com", "instagram.com"],
        reddit: ["www.reddit.com", "reddit.com", "old.reddit.com"],
      };
      if (u.username || u.password || !hosts[app].includes(u.host)) return;
      path = u.pathname.replace(/^\//, "").replace(/\/$/, "");
    } catch {
      return;
    }
  }
  let match;
  if (app === "tiktok") {
    match = path.match(/^(?:@([\w.]{1,30})\/video\/)?(\d{10,22})$/);
    if (match)
      return {
        id: match[2],
        label: match[1] ? "@" + match[1] : match[2],
        path: match[1] ? path : "player/v1/" + match[2],
        player:
          "https://www.tiktok.com/player/v1/" + match[2] + "?autoplay=0&loop=0",
      };
  }
  if (app === "x") {
    match = path.match(/^(?:(\w{1,15}|i\/web)\/status\/)?(\d{1,22})$/);
    if (match)
      return {
        id: match[2],
        label: match[1] ? "@" + match[1] : match[2],
        path: match[1] ? path : "i/status/" + match[2],
        player:
          "/post?id=" +
          match[2] +
          (match[1] ? "&author=" + encodeURIComponent(match[1]) : ""),
      };
  }
  if (app === "reddit") {
    match = path.match(
      /^\/?r\/(\w{2,21})\/comments\/([a-z0-9]{3,12})(?:\/([\w-]{1,200}))?$/i,
    );
    if (match)
      return {
        id: match[2],
        label: (match[3] || match[2]).replace(/_/g, " "),
        path: path.replace(/^\//, "") + "/",
      };
    match = path.match(/^(?:\/?r\/)?(\w{2,21})$/);
    if (match)
      return {
        id: "r/" + match[1].toLowerCase(),
        label: "r/" + match[1],
        path: "r/" + match[1] + "/",
        community: true,
      };
    return;
  }
  if (app === "instagram") {
    match = path.match(/^(p|reel)\/([\w-]{5,30})$/);
    if (match)
      return {
        id: match[2],
        label: (match[1] === "p" ? "Post " : "Reel ") + match[2],
        path: path + "/",
        player: "https://www.instagram.com/" + path + "/embed/",
      };
  }
  let handle = path.replace(/^@/, "");
  if (
    (app === "x" ? /^\w{1,15}$/ : /^[\w.]{1,30}$/).test(handle) &&
    /\w/.test(handle)
  )
    return {
      id: "@" + handle.toLowerCase(),
      label: "@" + handle,
      path:
        (app === "tiktok" ? "@" : "") +
        handle +
        (app === "instagram" ? "/" : ""),
    };
}
