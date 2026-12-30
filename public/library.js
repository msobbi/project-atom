// Normalise only public, explicitly selected links. Never resolve redirects.
export function item(app, raw) {
  let value = raw.trim(),
    path = value;
  // Links typed in the car often omit the scheme. The host is still checked.
  if (/^[\w-]+(\.[\w-]+)*\.com\//i.test(value)) value = "https://" + value;
  if (/^https:/i.test(value)) {
    try {
      const u = new URL(value);
      const hosts = {
        tiktok: ["www.tiktok.com", "tiktok.com", "m.tiktok.com"],
        x: [
          "x.com",
          "www.x.com",
          "mobile.x.com",
          "twitter.com",
          "www.twitter.com",
          "mobile.twitter.com",
        ],
        instagram: ["www.instagram.com", "instagram.com"],
        reddit: [
          "www.reddit.com",
          "reddit.com",
          "old.reddit.com",
          "new.reddit.com",
        ],
      };
      if (u.username || u.password || !hosts[app].includes(u.host)) return;
      path = u.pathname.replace(/^\//, "").replace(/\/$/, "");
    } catch {
      return;
    }
  }
  let match;
  if (app === "tiktok") {
    // A creator's public playlist. TikTok's player runs all of it in one frame.
    match = path.match(
      /^@([\w.]{1,30})\/playlist\/([^/?#"<>]{1,300})-(\d{10,22})$/,
    );
    if (match) {
      let name = match[2];
      try {
        name = decodeURIComponent(name);
      } catch {}
      return {
        id: "list/" + match[3],
        label: name.slice(0, 40) + " · @" + match[1],
        path,
        list: true,
        player:
          "https://www.tiktok.com/player/v1/" +
          match[3] +
          "?autoplay=0&listType=playlist&list=" +
          match[3],
      };
    }
    match = path.match(/^(?:@([\w.]{1,30})\/(?:video|photo)\/)?(\d{10,22})$/);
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
    path = path.replace(/(\/status\/\d+)\/(?:photo|video)\/\d$/, "$1");
    match = path.match(/^(?:(\w{1,15}|i\/web)\/status\/)?(\d{1,22})$/);
    if (match)
      return {
        id: match[2],
        label: match[1] ? "@" + match[1] : match[2],
        path: match[1] ? path : "i/status/" + match[2],
        // The document X's own widget creates. Its separate origin keeps X
        // scripts away from Atom storage.
        player:
          "https://platform.twitter.com/embed/Tweet.html?dnt=true&theme=dark&id=" +
          match[2],
      };
  }
  if (app === "reddit") {
    match = path.match(
      /^\/?(r\/\w{2,21}\/comments\/([a-z0-9]{3,12}))(?:\/([\w-]{1,200})(?:\/([a-z0-9]{3,12}))?|\/(?:[\w-]|%[0-9a-f]{2}){1,600})?$/i,
    );
    if (match)
      return {
        id: match[2] + (match[4] ? "/" + match[4] : ""),
        label: (match[3] || match[2]).replace(/_/g, " "),
        path: [match[1], match[3], match[4]].filter(Boolean).join("/") + "/",
      };
    match = path.match(/^\/?(?:u|user)\/([\w-]{3,20})$/i);
    if (match)
      return {
        id: "u/" + match[1].toLowerCase(),
        label: "u/" + match[1],
        path: "user/" + match[1] + "/",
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
    match = path.match(/^(?:[\w.]{1,30}\/)?(p|reel)s?\/([\w-]{5,30})$/);
    if (match) {
      path = match[1] + "/" + match[2];
      return {
        id: match[2],
        label: (match[1] === "p" ? "Post " : "Reel ") + match[2],
        path: path + "/",
        player: "https://www.instagram.com/" + path + "/embed/",
      };
    }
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
      ...(app === "instagram" && {
        profile: true,
        player: "https://www.instagram.com/" + handle + "/embed/",
      }),
    };
}
