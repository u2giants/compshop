# Authentik — mothballed (historical reference only)

> **Do not use this document to set up sign-in.** Authentik is mothballed until
> further notice, and Microsoft 365 is the company single sign-on
> ([owner ruling, 2026-12-24](https://github.com/popcre/ai-devops/blob/main/docs/owner-rulings.md#2026-12-24--microsoft-365-is-the-company-single-sign-on-authentik-is-mothballed)).
> Do not connect any app to Authentik, turn it back on, or recommend it without a
> new owner ruling.
>
> CompShop signs users in with Microsoft and Google directly, plus email. The
> current setup is in [configuration.md](configuration.md#microsoft-oauth). The old
> Authentik bridge (`keycloak` provider and `oidc-compat` service) is kept but off.
>
> Everything below describes an earlier setup that is no longer in use. It is kept for
> reference and is not maintained.

Authentik was set up at `https://auth.designflow.app` (self-hosted on the Tencent Cloud VPS via Coolify).
It was intended as the single identity provider for CompShop, Twenty CRM, HiClaw, PopDAM, and Coolify itself.

Server addresses, directory settings, account names and admin access steps are
deliberately not recorded here, because this repository is public.

---

## Login methods (historical)

| Method | How it worked |
|---|---|
| **Microsoft 365** | OAuth2 source |
| **Google** | OAuth2 source |
| **Active Directory (LDAP)** | LDAP source, limited to POP Creations accounts |
| **Local credentials** | Authentik built-in user store |

LDAP and local credentials used the username + password flow. Microsoft 365 and Google appeared as buttons on the Authentik login page.

---

## OAuth2 Providers (historical)

Every application that used Authentik SSO needed its own OAuth2/OpenID provider. **Two settings were mandatory** — missing either one caused an `insufficient_scope` error in the app:

| Setting | Required value |
|---|---|
| **Property mappings** | `openid`, `email`, `profile` (all three must be attached) |
| **Signing key** | `authentik Internal JWT Certificate` |

Providers and their application assignments before Authentik was mothballed:

| Provider | App | Notes |
|---|---|---|
| CompShop | CompShop | Redirect URI: `https://api.comp.designflow.app/auth/v1/callback` |
| Twenty CRM | Twenty CRM | |
| twenty-crm | Twenty CRM | Duplicate — both fixed; prefer the one assigned to the application |
| HiClaw | HiClaw | |
| PopDAM | PopDAM | |
| Coolify | Coolify | |

How a provider was created (do not create new ones):
1. Authentik admin → **Applications → Providers → Create → OAuth2/OpenID Provider**
2. Set signing key and all three scope mappings before saving
3. Create the Application and link it to the provider

---

## Branding (historical)

A version string was injected into every Authentik screen via **System → Brands → default → Custom CSS**:

```css
body::after {
  content: "authentik <version> · cfg <date>: <summary of last change>";
  position: fixed;
  top: 6px;
  right: 10px;
  z-index: 9999;
  font-family: monospace;
  font-size: 11px;
  color: rgba(120,120,120,0.7);
  pointer-events: none;
  white-space: nowrap;
}
```

This string was updated with every Authentik configuration change, so anyone looking at a login screen could tell what version of config was running.
