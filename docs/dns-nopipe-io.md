# nopipe.io DNS

Registrar and authoritative DNS: **Porkbun** (nameservers `maceio`,
`salvador`, `curitiba`, `fortaleza`.porkbun.com). Porkbun account `jdotdev`.
The apex is fronted by Cloudflare Pages project `nopipe-site`; the zone itself
is not on Cloudflare.

API access: the keypair is in 1Password as item **`Porkbun API`** in the
**Vesper** vault (`username` = `pk1_…` apikey, `password` = `sk1_…`
secretapikey). Verified against `POST
https://api.porkbun.com/api/json/v3/ping` on 2026-12-05:
`credentialsValid: true`, `account: jdotdev`, `scopes: ["full"]`,
`domains: ["all"]`. Earlier notes claiming no Porkbun credential exists on
this host are wrong — it is in 1Password, not in the credstore or
`~/.hermes/.env`.

## Current records (2026-12-05, after the wildcard removal below)

```
ALIAS  nopipe.io      nopipe-site.pages.dev   ttl=600
CNAME  www.nopipe.io  nopipe-site.pages.dev   ttl=600
NS     nopipe.io      curitiba.porkbun.com    ttl=86400
NS     nopipe.io      fortaleza.porkbun.com   ttl=86400
NS     nopipe.io      maceio.porkbun.com      ttl=86400
NS     nopipe.io      salvador.porkbun.com    ttl=86400
```

The wildcard `CNAME *.nopipe.io -> pixie.porkbun.com` was **deleted**
2026-12-05 (`dns/delete` id 527168928 → SUCCESS); every unconfigured name now
returns empty instead of parking, confirmed against `@1.1.1.1` for `admin`,
`api`, `east`, `login`. A real `www` CNAME was **added** the same day
(`dns/create` → id 609107828). The apex `ALIAS` is unchanged and still the only
record that serves anything real: `https://nopipe.io/` returns 200, 2,533
bytes, sha256 `5d314eab…` — identical to `https://nopipe-site.pages.dev/` and
`site/dist/index.html` in this repo.

**`www.nopipe.io` resolves but does not yet serve.** The CNAME points at Pages,
but Pages will not present a certificate for a hostname it has not been told to
serve, so HTTPS fails until `www.nopipe.io` is added as a custom domain on the
`nopipe-site` Pages project. That is a dashboard action: the host's Cloudflare
API tokens have no Pages scope (the read token returns Authentication error,
the wrangler OAuth token with `pages:write` expired 2026-03-04), and the Vesper
`Cloudflare` 1Password item is a dashboard login, not an API token. Steps are
in the "Exact steps" section below (Cloudflare half). Until then, `www` is the
one unfinished piece; the wildcard cleanup and the apex are complete.

## Done — dead records removed

Two A records pointed at `98.89.6.40`, an AWS address left over from the
retired nanoclaw / `orca-jumpbox` cluster (offline since 2026-11-21). Both
failed TLS with a certificate-name mismatch and returned 404 over plain HTTP.
Both were deleted via the Porkbun API on 2026-12-05 (`dns/delete` returned
`SUCCESS` for each):

```
A  api.nopipe.io   98.89.6.40  ttl=600  (record id 529223438)  DELETED
A  east.nopipe.io  98.89.6.40  ttl=600  (record id 528973124)  DELETED
```

`east.nopipe.io` was a second instance of the same dead host, not previously
noted. Post-deletion `dns/retrieve` confirms neither record remains.

**Both names still resolve**, because the wildcard now answers for them:
`dig @1.1.1.1 api.nopipe.io A` returns the `pixie.porkbun.com` parking
addresses `207.207.210.229` / `207.207.210.107`. That is the wildcard doing
exactly what the next section is about — nothing points at the dead AWS host
any more. Controls re-probed after the change and unaffected:
`https://nopipe.io/` 200 / same sha256, `https://ve5p3r.dev/healthz` 200,
`https://jdot.dev/healthz` 200.

## Recommended — remove the wildcard

`CNAME *.nopipe.io -> pixie.porkbun.com` should go.

On a domain whose only live surface is one static page, the wildcard makes
every name that was never configured — `admin`, `login`, `webmail`, `vpn`,
and 90+ others tested — resolve to Porkbun parking. The cost is concrete:

- It makes deleted records look alive. The two dead records above still
  resolve after deletion, so DNS gives no signal that a retirement worked.
- It gives attack surface reconnaissance free positive hits, and defeats
  monitoring: nothing can distinguish a real host from a typo.
- It serves no live hostname. Nothing under `*.nopipe.io` works today.
  `www.nopipe.io` is **already broken**: it resolves only via the wildcard to
  parking and fails TLS (`tls alert handshake failure`), including when
  forced to the Pages IP with correct SNI — so `www` is not a configured
  Pages custom domain and the wildcard is not keeping it up.

Removing it changes no working behaviour. The apex is an `ALIAS` on the zone
root and is unaffected by a wildcard at `*`.

### Records that must exist afterwards

Required for the apex to keep working — leave untouched:

```
ALIAS  nopipe.io  nopipe-site.pages.dev  ttl=600
```

plus the four `NS` records. Nothing else is needed for the site as it stands.

For `www.nopipe.io` to work — it does not work now, so this is a fix, not a
preservation — a real record is needed **and** the hostname must be added to
the Pages project, or it will fail TLS exactly as it does today:

```
CNAME  www.nopipe.io  nopipe-site.pages.dev  ttl=600
```

### Exact steps

Porkbun — <https://porkbun.com/account/domainsSpeedy>, account `jdotdev`,
`nopipe.io` → **DNS** / Edit DNS records:

1. Find the row `CNAME` / host `*` / answer `pixie.porkbun.com` and
   **delete** it.
2. Optional, to fix `www`: **Add** a record — Type `CNAME`, Host `www`,
   Answer `nopipe-site.pages.dev`, TTL `600`.

Cloudflare — only if step 2 was done. Dashboard → account
`05810859e858cdd099e6e7aee68da89d` → **Workers & Pages → `nopipe-site` →
Custom domains → Set up a custom domain**, enter `www.nopipe.io`. Without
this the CNAME resolves but TLS still fails, because Pages will not serve a
hostname it has no certificate for.

Verify after, allowing for the 600 s TTL:

```
dig +short @1.1.1.1 admin.nopipe.io A        # expect: empty (wildcard gone)
dig +short @1.1.1.1 api.nopipe.io A          # expect: empty
curl -sI https://nopipe.io/                  # expect: 200, unchanged
curl -sI https://www.nopipe.io/              # 200 only if step 2 + Pages done
```
