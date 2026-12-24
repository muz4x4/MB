# Muz 4x4 race relay

The meeting place that lets up to six phones race each other in [Muz 4x4](https://muz4x4.github.io/muz-simple-apps/muz-4x4.html). It passes messages between the phones in one race. It has no accounts, and wipes each race ten minutes after the last phone leaves.

It runs on Cloudflare's free Workers plan:

[![Deploy to Cloudflare](https://deploy.workers.cloudflare.com/button)](https://deploy.workers.cloudflare.com/?url=https://github.com/muz4x4/muz-simple-apps/tree/main/relay)

1. Tap the button and sign in to Cloudflare, or make a free account.
2. Connect GitHub when asked, leave every box as it is, and tap **Create and deploy**.
3. When it finishes, open the address ending in `workers.dev`. It should say the relay is running.

The game only talks to the address in its `RELAY` line and its Content Security Policy, and the relay only answers the game's own site.
