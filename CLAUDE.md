# Putting this card online

This is a finished static site in `docs/`. The job is to publish it on GitHub Pages at the owner's own address. Do not redesign it, add a framework or add a build step.

## Ask the owner first
1. The message: greeting name, paragraph and sign-off.
2. The address they want: a subdomain (`card.example.com`), a root domain (`example.com`), or the default `USERNAME.github.io/REPO`. Also ask who manages their DNS.
3. The repo name, and whether a public repo is fine. GitHub's free plan needs a public repo for Pages, so the message will be readable in the repo as well as on the site.

## Steps
1. In `docs/index.html`, find `YOUR MESSAGE` and replace `[NAME]`, `[YOUR PARAGRAPH]` and `[LOVE, YOUR NAME]` with their exact words. Keep the styles. Line breaks inside the paragraph are kept as typed. Escape `&` and `<`.
2. Replace both `https://SITE_URL` values with the live address, without a trailing slash (include `/REPO` if using the default address).
3. Preview with `python3 -m http.server 8000 -d docs` and let the owner approve it before anything is pushed.
4. Create the repo, push to `main`, then set Pages to deploy from branch `main`, folder `/docs`.
5. For a custom domain, set it in the repo's Pages settings, which also needs a `docs/CNAME` file holding just the domain. Read GitHub's current custom-domain documentation for the DNS records and give the owner the exact ones to add: a CNAME to `USERNAME.github.io` for a subdomain, or GitHub's A/AAAA records for a root domain. Check for existing records on that name before replacing any.
6. When the certificate is ready, turn on Enforce HTTPS.

## Check before calling it done
- The live page loads over HTTPS with no console errors, and no `[NAME]`-style placeholder or `SITE_URL` is left: `grep -nE "SITE_URL|\\[NAME\\]|\\[YOUR PARAGRAPH\\]|\\[LOVE" docs/index.html` prints nothing.
- Scrolling opens the card, blooms the bouquet and reaches the message; scrolling up reverses it.
- It works on a real phone. Frame rate has not been measured on real hardware.

## Good to know
- All paths are relative, so it works from a domain root or a `/REPO/` folder.
- The page scrolls inside `#card`, not the window.
- `noindex` asks search engines not to list the page. It is not privacy: anyone with the link can read it.
