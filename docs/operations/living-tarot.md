# Living Tarot at cerbanimo.cc/tarot/

The Cerbanimo flagship build copies the self-contained studio to /tarot/. The existing production workflow deploys from main. Guild mirrors omit the studio. No global account, installed-family shell, or Civweave credential participates in printing. The service worker only caches the public studio and install assets.

## Enable printer sign-in

1. In The Game Crafter, configure the Living Tarot application URL as https://cerbanimo.cc/tarot/ if setting one. The callback is https://cerbanimo.cc/tarot/api/callback with a one-time state parameter.
2. In the Cloudflare dashboard open Workers & Pages → cerbanimo-cc → Settings → Variables and Secrets → Production. Add TGC_API_KEY_ID for the application identifier and TGC_PRIVATE_KEY as an encrypted secret for its matching private key. Never add a password, private key or session credential to GitHub, the HTML or logs.
3. Redeploy the current production commit via the Deploy Cerbanimo public site workflow. Check https://cerbanimo.cc/tarot/api/status in a signed-out browser. Expect configured true and connected false. Missing credentials keep direct uploads disabled. The app can still produce all manual print exports.

## Test a private draft

Use a customer test account with a designer profile. Choose Print & order, inspect all four sections and select a deck or complete set. Review the selection. Connect the printer account in a new tab, return to the studio and check the connection. Select the correct designer. Only explicitly consenting and pressing Upload creates a new game and sends rendered art. This creates real files in that account.

The API session uses a short-lived, encrypted HttpOnly cookie. The app requests account and designer information plus file and game permissions. It never receives the customer’s password. Printed artwork includes any dedication. The editable project, personal intentions, colour notes and full digital guide remain local. Disconnect after use.

A full draft contains one shared reverse, 78 fronts, one 90-card tuck box and 40 guide pages. Check the physical fit, fold positions and page order. The printer lists 40 pages but the BookletPage API documentation says 20. If page creation stops, review the draft and add missing files manually using the studio export. Cancelling a transfer does not delete earlier uploads. Do not retry blindly or assume an interrupted transfer rolled back.

The printer must accept every proof before checkout. Review in My Creations. Add to cart there or return to the same open studio to prepare a cart. Check quantity and total before paying. The customer pays the printer directly. No payment endpoint, automatic publication, automatic proof approval, storefront markup or stored payment details are part of this flow.

## Regression tests

Run `node --test site/cerbanimo-cc/printer.test.mjs` on Node 22 or newer. Tests simulate the provider. Verify /tarot/ on the production domain after deploying. Bump the cache version in the scoped service worker for offline asset changes.

- [API application and sign-in](https://www.thegamecrafter.com/developer/APIKey.html)
- [Printer cart](https://www.thegamecrafter.com/developer/Cart.html)
- [Page numbering](https://www.thegamecrafter.com/developer/BookletPage.html)


## Guest service

A customer can create a proof link without signing in. This compressed URL fragment contains the chosen print colours, shared back, quantity and any printed text. The deck-only option omits booklet and box settings. Private notes and unused backs are excluded. Long links may be truncated in messages. Share only with a trusted organiser. This is a link to the design and does not automatically notify the studio.

For a managed inbox, configure TAROT_INBOX_KEY as a new, random encrypted production secret of at least 24 characters on cerbanimo-cc. Keep it separate from the printer credentials. The production workflow uses an existing TAROT_ORDERS binding or a GitHub Actions variable TAROT_ORDERS_NAMESPACE_ID pointing to a dedicated empty KV namespace. When neither is set and the deployment token has permission, the workflow finds or creates cerbanimo-living-tarot-orders. The binding is staged only for this site's deployment. No manual dashboard binding is needed. Redeploy after configuration and check /tarot/api/guest on the custom domain. If disabled, the customer can still share a proof link.

When enabled, customers can press Send to the studio after reviewing their selection. This creates an unpaid request. A private tracking link is displayed and a shortcut to the latest request is saved locally. Anyone with the tracking link can view the status and use the returned checkout link. No customer email or shipping details are collected by this service. Requests expire in 14 days. KV changes may take about a minute to appear. The short submission cooldown is best effort. Monitor KV use and set edge rate limits before large campaigns.

1. Visit https://cerbanimo.cc/tarot/desk regularly. Unlock the inbox with TAROT_INBOX_KEY. The desk does not send notifications.
2. Open the isolated proof, verify quantity, edition and print images. Prepare it with the studio designer account using the existing upload or the manual print files. Complete the printer's proofs. If the API refuses the later guide pages, finish the guide manually.
3. In that game's Shop Preferences enable unlisted viewing and sales while unpublished. Anyone with the direct link may purchase. Verify signed-out access, edition, pricing and guest checkout availability. Avoid public listing and never share an authenticated shopping session.
4. Enter the verified shop link against the matching request in the inbox. Release it. The customer can refresh their tracking page and pay the printer directly. For a proof received by message, return the link privately through the same channel.
5. Close and erase after fulfilment. Expiry and closing apply to the inbox record only. Manage sales access and file retention separately at the printer. No purchase, cancellation or refund is triggered by the inbox.

