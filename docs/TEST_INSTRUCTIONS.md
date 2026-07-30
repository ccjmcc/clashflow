# Reviewer and manual test instructions

No account, payment, provider subscription URL, or license is required.

## Basic test without a real proxy

1. Install ClashFlow and open the dashboard.
2. Read the local-data disclosure and select **Agree and continue**.
3. Select **Direct** and verify the status changes to Direct.
4. Select **System** and verify Chrome returns to the operating system proxy
   configuration.
5. Create a fixed SOCKS5 profile named `Local test` with host `127.0.0.1` and
   port `1080`. Leave username/password blank.
6. Save it. Activating it will set Chrome's proxy configuration; browsing will
   fail unless a proxy is actually running at that address. Return to System.

## Smart routing

1. Create a Smart routing profile.
2. Use `127.0.0.1:1080` as the SOCKS5 endpoint.
3. Add `example.com` under Proxy domains and `example.org` under Direct domains.
4. Save and activate it. ClashFlow creates a local PAC configuration.
5. Return to System after inspection.

## Import/export

1. Open Import & export.
2. Paste `Demo|http://127.0.0.1:8080` and import it.
3. Export JSON. Confirm the file contains a ClashFlow backup.
4. Credential exports remain disabled until the user explicitly checks
   **Include usernames and passwords**.

## Optional authentication permission

1. Edit a fixed profile and add a username.
2. Select Save.
3. Chrome asks for optional website access so the extension can receive proxy
   authentication challenges.
4. Declining the request prevents the credential-bearing profile from being
   saved and displays an explanation.

## Conflict behavior

If policy or another extension controls `chrome.proxy`, ClashFlow displays a
conflict warning and disables proxy switching rather than overriding it.

## Cleanup

Set ClashFlow back to **System** before uninstalling or finishing the review.
