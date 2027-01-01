# VZN.EAD website

One folder of content makes two sites: visionbyead.com and agency.visionbyead.com.

- `content/projects/<name>/`: one folder per project. `project.json` holds the words and settings, next to its pictures and clips.
- `content/site/site.json`: the four home page projects, contact links, logos and the year's reel. A link left empty is not shown.
- `src/`: the design. `build.mjs` turns content and design into finished pages in `dist/`.

See it on this computer: `node serve.mjs`, then open http://localhost:4180 (main) or http://localhost:4181 (agency).

## Add a project

Copy a project folder, rename it (small letters, numbers and dashes; this is the page address) and change `project.json`.

- `order`: the highest number comes first in the portfolio.
- `type`: `commercial`, `fashion`, `event` or `personal`.
- `show`: which parts the page has: `about`, `credits`, `selects`.
- `thumb`: the moving thumbnail. One file, or a list such as `["select-2.mp4", "select-4.mp4"]` to play several cuts in turn.
- `agency`: what was made for the agency site. Leave it out to keep the project off it.
- `hidden`: `true` takes the project off both sites without deleting it.
- Every picture needs a smaller copy whose name ends in `-s.webp`, and `share.jpg` is 1200 by 630.

If something is missing, the build stops and says what, and the site that is already live stays up.

## Netlify

Two Netlify sites use this repo. The agency one has the variable `SITE` set to `agency`.

## VZN.EAD Admin

The easy way to do all of this without code. Try it on this computer with `node admin/practice.mjs`, then open http://localhost:4190. The practice copy never touches the real GitHub, Netlify or website. Add `--fresh` to start the practice copy again.

Agency sections live in `content/site/site.json` under `agency`. `"off": true` hides one.

## Visitors and security

Visits are counted by [Umami](https://cloud.umami.is) without cookies, on both sites under one name (the site is shown as Main or Agency on every action). The line that loads it is `COUNT` in `src/pages.mjs`, and what gets counted is `count(...)` in `src/client.js`.

`build.mjs` writes the protections each site sends (`_headers`). The browser only runs code from the site itself, YouTube and Umami. If you ever add another outside service, add its address to `rules` there, or the browser will block it. `node serve.mjs` shows the site with the same protections.

The admin's Visitors page shows Umami's share page. Its address is the variable `UMAMI_SHARE` on the admin site on Netlify, never in this repo, because anyone who has it can see the numbers. To stop it, delete the share link in Umami, under the website's settings.

Only the GitHub account that owns the repo can open the admin. To let in someone else, add `ADMIN_LOGINS` to the admin site on Netlify (GitHub names, with commas).
