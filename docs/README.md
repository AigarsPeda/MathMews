# Math Mews public pages

Open [the English site](index.html), [Latviešu](lv/index.html) or [Русский](ru/index.html) locally. The deployed root is [GitHub Pages](https://aigarspeda.github.io/MathMews/). A change in this checkout leaves the deployed version untouched.

| Page | English | Latviešu | Русский |
| --- | --- | --- | --- |
| Home | [Home](index.html) | [Sākums](lv/index.html) | [Главная](ru/index.html) |
| Privacy | [Privacy](privacy.html) | [Privātums](lv/privacy.html) | [Приватность](ru/privacy.html) |
| Support | [Support](support.html) | [Atbalsts](lv/support.html) | [Помощь](ru/support.html) |
| Account deletion | [Delete account](delete-account.html) | [Konta dzēšana](lv/delete-account.html) | [Удаление аккаунта](ru/delete-account.html) |

## Editing

- [Store copy](../release/ios/metadata.json) supplies the game descriptions. [Website copy](../scripts/backend/public-site-content.mjs) contains navigation, support and deletion instructions.
- [Privacy text](../legal/privacy-policy-content.ts) and [public contacts](../constants/legal.ts) are shared with the app. Only publisher and support fields can be passed from the environment into the site generator.
- [The generator](../scripts/backend/generate-legal-pages.mjs) writes 12 pages and a sitemap, and copies the existing cat preview. Edit [styles](site.css) and [language navigation](site.js) directly.
- `npm run release:ios:prepare` refreshes these files and the local store listing. `npm run legal:generate` refreshes just this site. Neither command deploys anything.
- `node --test scripts/backend/test-public-site.mjs` checks the checked-in site against the source, languages, local links, public contacts and deployment file list.

Language changes keep the same page. Direct file links work without JavaScript. Over HTTP, the switch preserves history, scroll and the open puzzle answer. No external fonts, analytics scripts or language cookies are needed.

## Before publishing

Follow the [privacy and deletion checklist](../release/ios/App-Privacy.md). Confirm handling times and retention, verify the mailbox, and test the full linked-account deletion path. A mail link only opens a draft. Support must verify ownership, process the request and confirm completion.

[The Pages workflow](../.github/workflows/github-pages.yml) runs on matching pushes to main or manual dispatch. The explicit staging list contains the 12 HTML pages, sitemap, styles, script, cat artwork and .nojekyll. Keep project notes and release drafts outside this list. After an approved deployment, verify every HTTPS URL in [the listing](../release/ios/App-Store.md).
