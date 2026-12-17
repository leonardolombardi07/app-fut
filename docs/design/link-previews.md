# Link previews: what a shared link shows before anyone opens it

What a chat app or search engine shows for a link to the app, and why. The code is `apps/web/src/lib/head.ts` and `apps/web/src/lib/link-preview/`.

## 1. The one rule

**A preview never says more than the page itself says to someone who is not signed in.** A chat app fetches the address with no cookie, so the server answers it as it answers a stranger; and whatever it answers is copied into a conversation, where it stays. So:

- A screen behind sign-in previews as its **kind** (a pelada, a scoreboard, a caixa), never as its content: no group, no person, no score, no amount.
- **One exception, a pelada's own screen** (`/app/pelada/{id}`; owner's decision, 2026-12-17): whoever holds its link learns when and where it is, its day, time, duration, venue and neighbourhood, and nothing else: not its name, group, people, counts or money. Its areas (`placar`, `caixa`, `resenha`) keep their cards. A called-off or removed pelada says nothing.
- A minor is never named, money never appears, ties never appear. None of the three is in any query a preview reads.
- A picture is asked of the API **as no one**, even when a signed-in browser asks for it, because a picture is kept and handed to everyone alike.

## 2. What the scrapers really do

- **WhatsApp** fetches from the sender's phone while the link is typed, with no script and no cookie, and an impatient timeout. It reads `og:` tags only, and is reported to show nothing above 300 KB. It keeps a preview per exact address, with no way to refresh it.
- **Others** (iMessage, Telegram, X, Facebook, LinkedIn, Slack, Discord) read Open Graph or Twitter tags. Some read only the first part of the page (Slack about 32 KB), and the crawlers among them obey `robots.txt`.

What follows, and is built:

1. **Everything is in the server's HTML, early.** No preview tag is added by script; the tags sit in the first few KB.
2. **One picture size, 1200x630 PNG**, well under 300 KB. `scripts/share-cards.ts` refuses a card over 300 KB.
3. **A picture's address answers 200 directly**: no redirect, no sign-in, and `robots.txt` closes neither pages nor pictures.
4. **A picture that changes gets a new address**, because nobody can make WhatsApp forget one.
5. **The same HTML for every user agent.** Nothing sniffs for a crawler.
6. `og:title` is the page's own name and `og:site_name` the product's; the tab's `<title>` keeps both.

## 4. The model

One function, `pageHead`, makes every page's head from three sources, the later winning: the page's own messages (`meta.ts`), its share card (`card`), and what the server made from the page's data (`shared`), only for what a signed-out reader may see. The root adds what never changes (site name, locale, card type, icons, manifest).

### Share cards

A card is a kind of page (`link-preview/cards.ts`): its register, its page's name, a headline and a sentence. The same texts are the picture, its alt text and the preview's words, so they cannot disagree.

- **A card wears the register of the screen it opens.** Celebration (ink, volt, the scoreboard's type) only where the app uses it: the scoreboard, recaps, rankings, media, championship tables. Everything else is calm, and always where money, people, discipline or sign-in are near: a caixa's, a player's or a championship's discipline card never carries volt.
- **A screen under `/app` gets its card from its address** (`appCard`), in the `/app` route's head, the only head the server runs there (the area renders in the browser). A screen no pattern names gets `plain`, never `brand`: an unknown screen may be near money or a minor.
- **A pelada's own screen also gets its facts** (section 1's exception): the root route, rendered on the server for every page, asks for them only at `/app/pelada/{id}` (its `loader`, a branch the browser build drops), and the `/app` head passes them on as `shared`. Its title is the weekday and time, its text the date, duration and place, as the pelada's card on the group's home says them, on its group's clock.
- Players, venues, open calls and Descobrir items have no public page: each previews as its kind.

### What the server makes from data

`link-preview/preview.ts`, server only, asks the API's public named queries through `api-link/ask.ts`: `championship` (name, dates, place, whether it is over and who won; the description leads with the champion), `sessionAt` (a pelada's name and nothing else, only from the address its organizers chose) and `sessionPreview` (a pelada's start, clock, duration, venue and neighbourhood by its id, the same for every reader). A preview adds nothing to who reads what beyond section 1's exception.

### Structured data

Only where a search engine may index (Google ignores data on a `noindex` page): `WebSite` on `/`, `SportsEvent` on a published championship. No person is named.

## 6. Where pictures are drawn, and why

One set of templates (`link-preview/share-image.tsx`: Satori lays out, resvg draws, with the brand's fonts in the bundle), two kinds of picture:

- **The cards are files**, drawn before the build by `node apps/web/scripts/share-cards.ts` into `apps/web/public/og/{card}-{hash}.png` and committed, with `cards.gen.ts` naming them. A file is served by the CDN in milliseconds and cannot fail. The hash is of the card's SVG and the engine's version (the SVG is the same on every platform, since no system font is loaded). **`pnpm check` refuses stale pictures** (`share-cards.ts --check`): after changing a card, its texts, the tokens, fonts or templates, run the script and commit what it writes.
- **A picture made from data is drawn on request by the web app's server**: `/og/c/{id}/{version}.png`, `/og/p/{address}/{version}.png` and `/og/s/{id}/{version}.png` (a pelada's day and place, calm), the version a hash of everything drawn (including `drawing` from `cards.gen.ts`, so a template change moves every address).

Rejected: drawing in the API (fonts, templates and texts are the frontend's); `@vercel/og` (a tie to one host for nothing); a headless browser (a large function and seconds of cold start); draw on write into a bucket (a worker and a queue to save 150 ms; revisit only if pictures ever show people's photos); an outside image service (sends championships' names to a third party).

### Kept, and thrown away

- **The address is the version.** A rename, new dates, a champion, or a change in how pictures are drawn names a new address at once, so a picture is `immutable` for a year. This is the only invalidation that works on WhatsApp.
- **An older version's address is answered with the current picture** for five minutes, not a redirect: some readers follow none for a picture. Likewise an old card's address with no file behind it is drawn as the card is now, once per instance, for five minutes.
- **The server keeps, per subject, its current picture or that it shows nothing**, and trusts either for a minute after the API last said so. A version not yet asked about may be newer, so it is asked about, at most once a second per subject. An address not shaped like ours is answered 404 without asking; a 404 is kept by the CDN for a minute.
- **The CDN keeps a current picture for an hour** (`CDN-Cache-Control`): the longest a picture outlives a championship taken down.
- **The page itself is never cached**: it is rendered per request from the API's answer.

### Fallbacks

- The API answers with no result: the page keeps its card.
- The API cannot be reached: the page fails with 503 rather than hang. Not a pelada's screen in the app: it waits 1.5 s at most for its facts, then keeps its card, since the shell must never fail for a preview.
- A picture cannot be drawn: 503 `no-store`, and the reader shows the text alone.
- Every picture has alt text: the words drawn on it.

## 7. Search engines

- **Only the host `VITE_SITE_URL` names is indexed**, set in production only (`docs/operations.md`, "Vercel"); a new domain changes it in the same release. On any other host every page says `noindex`, carries no JSON-LD, `robots.txt` closes everything to search engines while leaving the preview crawlers in, and there is no sitemap.
- On the site's host, `robots.txt` (a route) closes only `/api/`. Private pages say `noindex` themselves, which a crawler must be let in to read; closing `/app` would also blind the preview crawlers.
- `sitemap.xml` lists the pages that are the same for everyone. Published championships are found by their links.
- A championship address with nothing a stranger may see says `noindex`. A championship's or pelada's former address redirects to the current one, which is canonical.

## 8. What only a public address proves, and how to prove it

Every tag and picture has been read from the server's HTML locally (`pnpm local`'s seed carries a published championship and a named pelada). **Open: no real unfurl has been seen.** A chat app cannot reach a private machine and Vercel's previews are behind sign-in, so the proof is on the production address after a release.

1. On the phone, in WhatsApp's conversation with yourself, **type or paste the link and wait** two seconds before sending: the preview is made while you type.
2. One link each: `/`, a published championship, `/p/{slug}` of a named pelada, an invite, and from inside the app a pelada (its day, time and place), its `placar`, its `resenha` and a caixa.
3. Check for each: the large picture (not a small square), the right card, the title without the product's name twice, the description not cut mid-word.
4. Repeat one link in iMessage, Telegram and Instagram direct.
5. Tools: Facebook's Sharing Debugger and LinkedIn's Post Inspector show the tags and picture; Google's Rich Results Test on `/` and a championship shows the JSON-LD; Telegram's `@WebpageBot` refreshes its copy.
6. From a computer: `curl -A "WhatsApp/2.23.20.0" -s https://<address>/app/pelada/x/placar | grep -o '<meta property="og:[^>]*>'`.

If the first share of a new championship shows no picture and the second does, a cold function missed WhatsApp's timeout; the fix is to draw the picture when the page is rendered.

**After each release, that production is indexed.** If the host or `VITE_SITE_URL` is off, production quietly tells search engines to leave. Check, signed out:

- `https://<production>/robots.txt` says `Allow: /` and names the sitemap;
- `/` has no `<meta name="robots">` and carries the `WebSite` JSON-LD;
- `/sitemap.xml` answers 200.

**Refreshing WhatsApp.** There is no button. To see changed text under the same address, add a query that means nothing (`?v=2`, then `?v=3`). Pictures need none: their addresses change by themselves. Old messages never change.

## 9. For the owner to decide

1. **An invite that names the pelada.** Today an invite previews only "Voce foi chamado para a pelada". Naming the group, day, place or places left needs part of the `invite` query read signed out, against the decision that the invite is read signed in, so it was not built.
2. **A public page for a game of a published championship** (`/c/{address}/jogo/{id}`): `match` is already public for those games; the final's link would preview its score on the scoreboard card.
3. **A public venue page.** The venue directory is public and has no page of its own; it would carry `Place` data and a venue card.
4. **The group's pelada link naming the group.** `/app/grupo/{id}/pelada` previews as a pelada. Naming the group needs an address its organizers chose (a stored shape), as `/p/{slug}` names a pelada; the next date is left out for good, as WhatsApp would keep the first week's.
5. **Decided, 2026-12-17: a pelada's own screen says when and where.** Anyone holding `/app/pelada/{id}` learns its day, time, duration, venue and neighbourhood (section 1). Its name stays out, though `/p/{slug}` says it: one link, one rule.
