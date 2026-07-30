# ClashFlow Privacy Policy

**Effective date:** July 31, 2026

**Developer:** cieuly

**Contact:** ccjm68371@gmail.com

**Website:** https://www.easytool.me/clashflow/

This policy describes how the ClashFlow Chrome extension handles information.

## Summary

ClashFlow is local-first. It does not create user accounts, operate a proxy
service, include advertising or analytics, or send extension data to the
developer. ClashFlow does not sell user data.

## Information handled on your device

ClashFlow can store the following in `chrome.storage.local`:

- proxy profile names, protocols, hosts, ports, and colors;
- subscription names, URLs, refresh schedules, and update status;
- bypass lists, domain-routing rules, PAC scripts, and PAC URLs;
- optional proxy usernames and passwords entered or imported by the user;
- interface language, theme, connection mode, and privacy-consent state.

This information remains in the user's Chrome profile unless the user chooses to
export a backup. Backup files are saved by the browser to a location selected by
the user. Backups exclude usernames and passwords by default. The user must
explicitly enable **Include usernames and passwords** to export them.

## Proxy authentication

When the active proxy asks for authentication, Chrome provides ClashFlow with an
authentication event that can include the request URL and proxy challenge.
ClashFlow checks that the challenge is for a proxy and responds with the active
profile's credentials. It limits repeated attempts for each request.

ClashFlow uses this event only in memory to complete proxy authentication. It
does not store, log, analyze, or transmit the request URL or browsing history.
Chrome's optional access to all sites is requested only when a proxy username is
configured.

## PAC URLs and network providers

When the user adds or refreshes a subscription, ClashFlow contacts that exact
URL to download its proxy list. Subscription URLs can contain provider account
tokens. ClashFlow stores them locally, sends them only to the selected provider,
and does not send them to the developer. Chrome asks the user to grant access to
that provider's domain before the first request.

If the user configures a PAC URL, Chrome may contact that URL to retrieve the
PAC file. If the user activates a proxy, browsing traffic is sent to the proxy
server chosen by the user. Subscription providers, proxy servers, and PAC hosts
are independent services with their own privacy practices. ClashFlow does not
provide, endorse, monitor, or control them.

## Data sharing, sale, and secondary use

ClashFlow does not transmit user data to the developer or third parties, sell
data, use data for advertising, use data for creditworthiness or lending, or
use data for any purpose unrelated to managing the user's Chrome proxy settings.

## Retention and deletion

Information remains in local Chrome extension storage until the user edits it,
uses **Clear every profile and setting**, clears extension data, or uninstalls
ClashFlow. The developer has no server copy to retrieve or delete.

## Security

Credentials are stored using Chrome's local extension storage and are not
end-to-end encrypted by ClashFlow. Anyone with access to the user's unlocked
Chrome profile or an unredacted backup may be able to access them. Users should
protect their device and avoid sharing backups that include credentials.

## Children's privacy

ClashFlow is a general-purpose configuration utility and is not directed to
children. It does not knowingly collect personal information from children.

## Changes

Material changes will be posted on the website and reflected in the extension
release notes with a revised effective date.

## Contact

Questions or privacy requests: **ccjm68371@gmail.com**
