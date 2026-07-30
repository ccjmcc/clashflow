# Chrome Web Store privacy practices — exact answers

Use these answers in the dashboard and re-check them if the code or permissions
change.

## Single purpose description

> ClashFlow lets users configure, switch, and locally route Chrome traffic
> through user-provided HTTP, HTTPS, SOCKS, and PAC proxy profiles, including
> compatible nodes downloaded from user-provided subscription URLs.

## Permission justifications

Paste the matching sections from
[`PERMISSIONS_JUSTIFICATION.md`](PERMISSIONS_JUSTIFICATION.md).

## Remote code

- **Are you using remote code?** No.
- Explanation if requested:

> All extension JavaScript and dependencies are bundled in the submitted
> package. ClashFlow does not download or execute remote extension code. A
> user-provided PAC URL is passed to Chrome's documented proxy API and is not
> loaded as extension JavaScript.

## Data handling categories

Conservative disclosure for the current build:

- **Authentication information:** Yes — optional proxy usernames and passwords
  and subscription URLs that may contain provider tokens are stored locally.
  They are used only for proxy authentication or sent to the chosen provider
  when the user adds or refreshes that subscription.
- **Web history:** Yes — Chrome can expose the current request URL during a
  proxy authentication challenge. ClashFlow uses it only ephemerally, does not
  store it, and does not transmit it.
- All other listed categories: No.

## Data usage certifications

Certify all of the following:

- Data is not sold to third parties.
- Data is not used or transferred for purposes unrelated to ClashFlow's single
  purpose.
- Data is not used or transferred to determine creditworthiness or for lending.
- Data is not used for personalized advertising.
- Data is not transmitted to the developer. A subscription URL is sent only to
  the provider explicitly chosen by the user to retrieve that subscription.

## Privacy policy

`https://www.easytool.me/clashflow/privacy/`

## Account and payment

- No account is required.
- No subscription, payment, license key, or reviewer credential is required.
- The extension does not provide a proxy service.
