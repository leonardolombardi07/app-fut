# Link previews: what a shared link shows before anyone opens it

Backlog row C26.6, built on 2026-12-12. The owner's words: "when I share a link to the app on WhatsApp I want it to show up with beautiful images, correct metadata and everything else". This is the design, the reasons, and how to prove it on a public address. The code is `apps/web/src/lib/head.ts` and `apps/web/src/lib/link-preview/`.

The people of the examples: **Rafa** organizes Quinta. **Bia** plays there. **Tiago** is in the same WhatsApp group but never opened the app. **Lu** runs an open championship, the Copa do Aterro. **Seu Jorge** got the championship's link from a nephew and has no account.

## 1. The one rule

**A preview never says more than the page itself says to someone who is not signed in.** A chat app fetches the address with no cookie, so the server answers it as it answers a stranger; and whatever it answers is then copied into a conversation, where it stays. So:

- A screen behind sign-in previews as its **kind** (a pelada, a scoreboard, a caixa), never as its content: no group, no person, no score, no amount.
- A minor is never named, money never appears, ties never appear. None of the three is in any query a preview reads.
- A picture is asked of the API **as no one**, even when a signed-in person's browser asks for it, because a picture is kept and handed to everyone alike.

## 2. What the scrapers really do

Researched on 2026-12-12. WhatsApp publishes little; what is marked "reported" comes from developers' write-ups, not from WhatsApp. Section 8 says what only a public address can prove.

| Reader | Who fetches | Reads | Picture limits | Keeps it for |
|---|---|---|---|---|
| **WhatsApp** | The **sender's own phone**, when the link is typed, with `User-Agent: WhatsApp/2.x`; the preview then travels inside the message. No JavaScript, no cookies, an impatient timeout | `og:title`, `og:description`, `og:image`, `og:url` in `<head>` | Documented: under 600 KB, at least 300 px wide, no wider than 4:1. Reported for years: nothing shows above **300 KB**. PNG or JPEG, never SVG | Per exact address, no tool to refresh |
| iMessage | The sender's device, with a user agent that names `facebookexternalhit` and `Twitterbot` | Open Graph; the touch icon when there is no picture | None published | Per device |
| Telegram | Its server (`TelegramBot`) | Open Graph | Reported to drop pictures near 1 MB | Until `@WebpageBot` is asked |
| X | `Twitterbot`, which obeys `robots.txt` | `twitter:*`, then Open Graph | Under 5 MB | Days; no tool any more |
| Facebook, Messenger, Instagram | `facebookexternalhit` | Open Graph; the first 512 KB of the page | At least 200x200; width and height tags let the first share draw at once | Until the Sharing Debugger scrapes again |
| LinkedIn | `LinkedInBot` | Open Graph | 1200x627 | About 7 days; Post Inspector refreshes |
| Slack | `Slackbot-LinkExpanding` | oEmbed, Twitter cards, Open Graph; reported to read only the first 32 KB | None published | About 30 minutes |
| Discord | `Discordbot` | Open Graph, `twitter:card`, `theme-color` | HTTPS | About 30 minutes |
| Google | Googlebot | `<title>`, the description, the canonical link, `robots`, JSON-LD | - | Its own crawl |

What follows from it, and is built:

1. **Everything is in the server's HTML, early.** No preview tag is added by script. The Open Graph and Twitter tags sit in the first 2 KB of the page and the canonical link and JSON-LD in the first 8 KB, well inside Slack's 32 KB.
2. **One picture size, 1200x630 PNG, about 40 KB.** It is the size every reader draws large, and flat colour packs to a seventh of the 300 KB floor. `scripts/share-cards.ts` refuses a card over 300 KB.
3. **A picture's address answers 200 directly**, with no redirect and no sign-in, and `robots.txt` closes neither pages nor pictures: the crawlers that draw previews obey it.
4. **A picture that changes gets a new address**, because nobody can make WhatsApp forget one.
5. **The same HTML for every user agent.** Nothing sniffs for a crawler.
6. `og:title` is the page's own name and `og:site_name` the product's: a preview shows the site on a line of its own, and iMessage strips a repeated one. The tab's `<title>` keeps both.

## 3. Inventory: every kind of link

"Before" is what the server's HTML said on staging on 2026-12-12, read with `curl`.

| Link | A signed-out reader sees | Before | Now |
|---|---|---|---|
| `/` | The landing page | Product name, description, the brand picture | The same, the picture drawn by the shared templates, plus `WebSite` data |
| `/c/{address}` published championship | Tables, games, scorers (adults' names) | Its name, dates and place; a picture whose name was cut at the bottom | Its name, dates, place and **champion once decided**; `SportsEvent` data |
| `/c/{id}` not published | Nothing of it | The generic championship text, the brand picture | The championship card |
| `/p/{slug}` of a named pelada | Its name only | Its name as title, the brand picture | Its name, on the calm card |
| `/p/{id}`, or a pelada with no name | Nothing of it | "Pelada", the brand picture | The pelada card |
| `/i/{invite}` | Nothing: the invite is read signed in | "Convite para a pelada", the brand picture | The invite card |
| `/privacidade`, `/termos` | The text | Title, description, the brand picture | The same on the calm card |
| `/entrar`, `/conectar` | The form | Title, the brand picture, `noindex` | The same on the calm card |
| **`/app/...`, any screen** | Nothing: sent to sign in | **"Joga Bonito" and the landing page's description, whatever the screen** | The card of the kind of screen, `noindex` |

The last row was the real gap, and it is the link people paste most. The signed-in area renders in the browser only (`ssr: false` on `/app`), so the server never ran a screen's own `head`: a scoreboard, a caixa and a profile all previewed as the landing page.

There is no public page for a player, a venue, an open call or a Descobrir item: each is a screen under `/app`, so each previews as its kind. Section 9 lists what a public page would add.

## 4. The model

One function, `pageHead`, makes every page's head from three sources, the later winning:

1. **The page's own messages** (`title`, `description` in `@repo/i18n` `meta.ts`).
2. **Its share card** (`card`): a picture, and words where the page gives none.
3. **What the server made from the page's data** (`shared`): only for what a signed-out reader may see.

```ts
pageHead({ title, description, path, hidden, card, data, shared })
```

It emits `<title>`, the description, Open Graph (`og:title`, `og:description`, `og:url`, `og:image` with its type, width, height and alt), Twitter (`twitter:title`, `twitter:description`, `twitter:image` with its alt), the canonical link, `robots` for a hidden page, and JSON-LD. The root adds what never changes: `og:site_name`, `og:type`, `og:locale` (`pt_BR`), `twitter:card` (`summary_large_image`), `theme-color`, the icons and the manifest. There is one locale, so no `hreflang`.

### Share cards

A card is a kind of page (`link-preview/cards.ts`): its register, its page's name, a headline and a sentence. The same three texts are the picture, its alt text and the preview's words, so they cannot disagree. Sixteen cards:

| Card | Register | For |
|---|---|---|
| `brand` | celebration | The landing page, and anything with no card of its own |
| `plain` | calm | Sign-in, the policy, the terms, the profile |
| `session` | calm | A pelada: its overview, players, teams, matches list |
| `invite` | calm | An invite link |
| `scoreboard` | celebration | The scoreboard and a match |
| `recap` | celebration | The resenha |
| `stats` | celebration | Statistics, rankings, comparisons |
| `media` | celebration | Photos and videos |
| `competition` | celebration | A championship or a league: its tables, games and scorers |
| `teams` | calm | A championship's teams, players, rules and discipline |
| `group` | calm | A group's pages |
| `ledger` | calm | Any caixa: a group's, a pelada's, a championship's |
| `player` | calm | A player's profile |
| `venue` | calm | A venue |
| `keeper` | calm | The goalkeeper's agenda and a pelada's keeper |
| `discover` | calm | Descobrir |

A signed-in screen whose address no pattern names gets `plain`, never `brand`: an unknown screen may be near money or a minor.

**A card wears the register of the screen it opens.** The celebration register (ink, volt, the scoreboard's type) only where the app itself uses it: the scoreboard, recaps, rankings, media and championship tables. Everything else is calm (paper and ink, no volt), and always where money, people, discipline or sign-in are near: a caixa's card, a player's or a championship's discipline never carries volt, because a player may be a minor, a caixa is money and discipline is moderation.

For the signed-in area, `appCard(pathname)` tells the kind from the address, in the `/app` route's head, which is the only head the server runs there. In the browser each screen's own head still names it in the tab.

### What the server makes from data

`link-preview/preview.ts`, server code only, asks the API's named queries through `api-link/ask.ts`:

- `championship`, public by rule 3 of "Who reads what": the name, dates, place, whether it is over and who won. The description leads with the champion.
- `sessionAt`, which tells a stranger a pelada's name and nothing else, and only from the address its organizers chose.

Nothing was added to the API and no query changed: who may read what is as it was.

### Structured data

Only where a search engine may index, since Google ignores data on a `noindex` page:

- `/`: `WebSite`, the name Google shows for the site.
- `/c/{address}`: `SportsEvent` with its name, dates, place and teams. No person is named. Google's event result also wants a street address, which a championship does not have, so this describes the page rather than promising a rich result.

`SportsOrganization` (a group) and `Place` (a venue) have no public page to sit on.

## 5. Journeys

**Rafa pastes Thursday's pelada in the group chat.** He copies the address from the browser, `/app/pelada/...`. Before the 14 players tap, they see "Pelada", "A lista de presença, os times e o placar do dia. Quem é do grupo abre e confirma.", and the calm card that asks "Quem vai?". Tiago, who never opened the app, learns what it is and that it is for the group; he does not learn the group's name, who is going or where. Bia taps and lands on the day.

**Rafa gave the pelada an address and a name.** `/p/quinta-no-aterro` now previews as "Quinta no Aterro" on the calm card: the name is the one thing a stranger is told, and Rafa chose to give the address out. By its id, or with no name, the same pelada shows the plain pelada card.

**Rafa shares the resenha on Friday morning.** The chat shows the celebration card "Como foi o jogo" and "O resumo do dia: placares, artilheiros e destaques. Quem é do grupo abre e vê." No score: the result belongs to the group. Whoever taps signs in and reads it.

**Bia sends the caixa to someone who has not paid.** "Caixa", "Quem pagou, quem falta e para onde foi o dinheiro. Só quem é do grupo vê.", on the calm card. No amount, no name, no volt.

**Rafa sends an invite.** `/i/...` shows "Convite para a pelada", "Você foi chamado para a pelada. Confirme presença em um toque, sem baixar nada.", and the card "Bora jogar?". It does not name the group or the day, because the invite is read signed in (section 9, decision 1).

**Lu posts the Copa do Aterro.** `/c/copa-do-aterro` shows "Copa do Aterro", its dates, the field and "Tabela, jogos e artilharia ao vivo", on a picture with the name in the scoreboard's capitals. Seu Jorge sees it in the family chat and opens the table without an account. When the final ends, the same link previews "Campeão: Gávea" in a volt badge: the picture's address changed with the result, so new shares get the new picture and old messages keep the one they were sent with.

**Lu takes the championship down.** The page answers like any unknown address within the same request; the picture stops being drawn within a minute and the CDN's copy lapses within the hour.

**Someone pastes a link to a player's profile.** "Jogador", "Jogos, gols e a trajetória de quem joga com você. Entre para ver o perfil.", the calm card. Not the name, not the photo: a profile is read by people who share a group.

## 6. Where pictures are drawn, and why

**Two kinds of picture, one set of templates** (`link-preview/share-image.tsx`: Satori lays out, resvg draws, with the brand's fonts inside the bundle).

- **The sixteen cards are files**, drawn before the build by `node apps/web/scripts/share-cards.ts` into `apps/web/public/og/{card}-{hash}.png` and committed, with `cards.gen.ts` naming them. A file is served by the CDN in milliseconds, costs no function time and cannot fail, which matters most for the links pasted most; WhatsApp's fetch is impatient.
- **What draws a card names it.** The hash is of the card's SVG and the PNG engine's version. Satori outlines the text from the fonts inside the bundle and resvg is told to load no font of the machine, so the SVG is the same on Windows and on Linux; hashing it rather than the PNG keeps the name independent of how a platform encodes the PNG. `cards.gen.ts` also carries `drawing`, a hash of every card's name and of sample pictures with every part of the layout (a badge, a date, a long name, both registers).
- **`pnpm check` refuses stale pictures.** `share-cards.ts --check` draws the SVGs again and fails when `cards.gen.ts` or the files in `public/og` differ from what it would write: a changed text, token, font, mark or template, a card added, a file left over. The fix is to run the script and commit what it writes. CI and the release run it too, on Linux; the cards were drawn on Windows, so the first CI run of this check is what proves the two agree. If they ever disagree, the check fails on every change, which is loud rather than silent.
- **A picture made from data is drawn on request by the web app's server**: `/og/c/{id}/{version}.png` and `/og/p/{address}/{version}.png`, the version a hash of everything drawn.

The options, and why the others lose:

| Option | Verdict |
|---|---|
| **The web app's server, Satori and resvg (WebAssembly)** | **Chosen.** A preview is a rendering of a page, which is the web server's one job; it has the fonts, the mark, the tokens and the messages already. About 150 ms a picture, no native binary, the same on Windows, in a script and in a function |
| The API draws | The API would carry fonts, templates and Portuguese texts, which are the frontend's, and a picture's layout would be tied to API releases, which only add between versions |
| `@vercel/og` | The same two engines behind a wrapper made for one host's edge runtime. It adds a tie to the host and takes nothing away |
| A headless browser in the function | Real CSS, but a 50 MB function and seconds of cold start: WhatsApp gives up first |
| Build time only | Right for what is fixed, which is why the cards are files. A championship is not known at build time |
| Draw on write, store in a bucket | Needs a worker, a queue and the bucket, none of which exist yet, to save 150 ms on a picture asked for a few times a day. Worth revisiting only if pictures ever show people's photos |
| An outside image service | Sends championships' names to a third party, and costs per picture |

### Kept, and thrown away

- **The address is the version.** Rename a championship, move its dates, decide its champion, or change how pictures are drawn (`drawing`, kept current by `pnpm check`, so nobody has to remember to bump a number): the page names a new address at once. So a picture is `immutable` for a year to whoever holds it. This is the only invalidation that works on WhatsApp.
- **An older version's address is answered with the current picture**, for five minutes (the CDN too), not with a redirect: some readers follow none for a picture.
- **An old card's address is answered with the card as it is now.** Redrawing a card removes its old file, but Facebook, LinkedIn or Discord may fetch a page they kept, naming it, again. `/og/{card}-{hash}.png` with no file behind it reaches a route that draws the current card once per instance and answers it for five minutes. Keeping every old file instead would grow the repository with each redraw, and a redirect is not followed by every reader.
- **The server keeps, per subject, its current picture (64) or that it shows nothing (1024)**, and trusts either for a minute after the API last said so; after that one small query decides. A subject taken down or never public, and a version already found not to be current, cost at most one query a minute. A version not yet asked about may be newer than the kept one (the page was rendered after a rename or a result this instance has not heard of), so it is asked about, at most once a second per subject; a request inside that second waits it out, once, and is answered as the API then says. So a published championship can be made to cost up to one query a second by asking for made-up versions; 16 versions found not current are remembered per subject. Right after a rename or a final, the new address shows the new picture, never the old one. An address that is not shaped like ours is answered 404 without asking. A 404 is kept by the CDN for a minute.
- **The CDN keeps a current picture for an hour** (`CDN-Cache-Control`, the standard header, so no host's API is used). An hour is the longest a picture outlives a championship being taken down, and it holds only what was public.
- **The page itself is never cached**: it is rendered for each request from the API's answer, so its words are right at once.
- The subject versions and `ETag`s of the named queries are not used: `championship` and `sessionAt` declare no `reads`, so they carry no tag, and the address already changes with the content. If `championship` gains one, the one-minute trust becomes a conditional request with no other change.

### Fallbacks

- The API answers with no result (not found, limited, down for a migration): the page keeps its card.
- The API cannot be reached: the page fails with 503, as before, rather than hang.
- A picture cannot be drawn: 503 `no-store` for that picture, and the reader shows the text alone. It is not kept, so the next request draws it again.
- Every picture has alt text: the words drawn on it.

### Cost on Vercel

- A card: a static file, no function.
- WhatsApp fetches from the sender's phone once per message typed: one page and one picture. A hundred shares of a championship in an hour are a hundred small page renders (one query each, on the `pages` budget of 300 a minute) and at most a few picture renders per region, the rest from the CDN.
- A new deployment empties the CDN, so each picture in use is drawn once more: 150 ms each.
- The function carries about 1 MB of fonts and WebAssembly, loaded only by the picture routes.

## 7. Search engines

- **Only the site's own host is indexed**: the one `VITE_SITE_URL` names, set in production only. On any other host (staging, a preview, a deployment's own `*.vercel.app` address, a build without the variable) every page says `noindex`, carries no JSON-LD, `robots.txt` closes everything to search engines while leaving the preview crawlers in (so a link can still be tried there), and there is no sitemap. The real championships are then never found twice, under a host that calls itself canonical.
- On the site's host, `robots.txt` (a route, since it depends on the host and the sitemap's address is absolute) closes only `/api/`. Private pages say `noindex` themselves, which a crawler must be let in to read; closing `/app` there would also blind the preview crawlers that obey the file.
- `sitemap.xml` lists the three pages that are the same for everyone. Published championships are found by their links: no query lists them to someone signed out.
- A championship address with nothing a stranger may see (never published, taken down, unknown) says `noindex`.
- Canonical links on public pages; a championship's former address redirects to the current one, which is the canonical one.

## 8. What only a public address proves, and how to prove it

**Proven on this machine** (2026-12-12), on the real API over a throwaway PGlite and the web app under `vite dev` (not a production build), with the app's own commands sent by the seeded organizer signed in by an emailed link, and each page read as WhatsApp would, with no cookie. The picture cache's timing and its count of queries were also driven against a stub API:

- **A published championship.** `/c/copa-aterro` and `/c/copa-do-aterro` (its id) both carry its name, dates and venue, the canonical address on its own, the `SportsEvent` JSON-LD, and a picture at `/og/c/copa-do-aterro/{version}.png` cached for a year. An unpublished one (`/c/copa-de-verao`) carries the generic championship card and `noindex`.
- **A goal does not move the picture**, which shows no score: same address, same description. **A result that crowns a champion does** (the final of the knockout): the kicker says it is over and the champion's badge appears. **So does a rename**: the page names the new address at once, the new address serves the new picture at once (within a second of the last question to the API it waits that second out), and an older address serves the new picture for five minutes.
- **No person in a preview.** A member of the group put on a team and scoring through the organizer's commands appears in the page's public scorers, but in none of the title, description, picture's text or JSON-LD. **No minor was put on a team**: age is ignored today (`isMinorOn` answers no for everyone, C24.2), the one seeded row recorded as a teen is in no group with a championship, and an organizer cannot set someone's birth date. The preview's safety rests on reading no person at all, which holds for anyone.
- **Unpublished and deleted.** Taking the address away or deleting the championship turns both of its addresses into the generic card with `noindex` at once; its picture answers 404 within the minute (section 6). The same holds for a pelada's address taken away and for a deleted pelada. An address once used stays its own: another championship or pelada is refused it, a former one included.
- **A pelada.** `/p/{id}` and a chosen address with no name show the generic card with `noindex`. With a name, its name and its calm picture; a rename changes the picture's address; a former address answers 307 to the current one; a member of its group with a cookie is sent to the day in the app.
- **A group's own screens and the invite.** `/app/grupo/{id}` and its caixa preview as their kind, without the group's name anywhere in the HTML; `/i/{code}`, real or not, shows the invite card and names nothing.
- The seed carries a published championship (`copa-aterro`) and a named pelada (`quinta-no-aterro`), so `pnpm local` shows both kinds of public page, tags and pictures, every time. Under `pnpm dev` the pages exist but their tags are generic: there is no API to ask.

**Not proven: any real unfurl.** A chat app cannot reach a private machine, and this session may not open the deployed app. What needs a public address: how each chat app shows the picture, its timeout on a cold first picture, the CDN's copy and its hour, and indexing (below).

Vercel's previews will not do either: they are behind Vercel Authentication, and a scraper cannot sign in. The proof is on the production address after a release, or on a preview whose protection the owner turns off for the test.

1. On the phone, open WhatsApp, the conversation with yourself. **Type or paste the link and wait** two seconds before sending: the preview is made while you type.
2. One link per row of section 3: `/`, a published championship, `/p/{slug}` of a named pelada, an invite, and from inside the app a pelada, its `placar`, its `resenha` and a caixa.
3. Check for each: the large picture (not a small square), the right card, the title without the product's name twice, the description not cut mid-word.
4. Repeat one link in iMessage, Telegram and Instagram direct.
5. Tools: Facebook's Sharing Debugger and LinkedIn's Post Inspector show the tags they read and the picture; Google's Rich Results Test on `/` and on a championship shows the JSON-LD; Telegram's `@WebpageBot` refreshes its copy.
6. From a computer: `curl -A "WhatsApp/2.23.20.0" -s https://<address>/app/pelada/x/placar | grep -o '<meta property="og:[^>]*>'`.

**After each release, that production is indexed.** Only the host `VITE_SITE_URL` names is indexed, decided by the host the server sees and that build-time variable. If either is off, production quietly tells search engines to leave. Check, signed out:

- `https://<production>/robots.txt` says `Allow: /` and names the sitemap;
- `/` has no `<meta name="robots">` and carries the `WebSite` JSON-LD;
- `/sitemap.xml` answers 200.

**Refreshing WhatsApp.** There is no button. It keeps a preview per exact address, on the sender's phone. To see a change, add a query that means nothing, `?v=2`, and next time `?v=3`. Pictures need none of it, since their addresses change by themselves; the query is only for text that changed under the same page address. Old messages never change: the preview was sent with them.

What to look for, since WhatsApp documents so little: whether the picture shows large on both Android and iPhone, and whether a cold function (the first picture of a championship after a release) answers inside its timeout. If the first share of a new championship shows no picture and the second does, the timeout is the cause, and the fix is to draw the picture when the page is rendered rather than when the picture is asked for.

## 9. For the owner to decide

1. **An invite that names the pelada.** The link pasted to bring people in is the one where a preview matters most, and today it can only say "Você foi chamado para a pelada". Showing "Pelada de Quinta, qui 20h, 9 de 14" needs a public slice of the `invite` query, read signed out. That is a change to who reads what, against the 2026-12-10 decision that the invite will require an account, so it was not built. If yes: which of group name, day and time, place, and places left.
2. **A public page for a game of a published championship.** `match` is already public for those games, but no address shows one. With `/c/{address}/jogo/{id}` the final's link would preview its score on the scoreboard card.
3. **A public venue page.** The venue directory is public by rule 3 and has no public page (section 25, "not built"). It would carry `Place` data and the venue's own card.
4. **`VITE_SITE_URL` stays the production address**, and only production's (`docs/operations.md`, "Vercel"). It is set today. It decides the one host that is indexed: changing the domain means changing it in the same release.
5. **`/og.png` is gone.** The site's picture is now `/og/brand-{hash}.png`. Nothing in the repository named the old address; a preview already sent keeps its copy. Old card addresses of this new form are answered (section 6); `/og.png` is not, since nothing names it.
