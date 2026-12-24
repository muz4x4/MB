# Muz 4x4 race server

Up to six people can race each other in [Muz 4x4](https://muz4x4.github.io/muz-simple-apps/muz-4x4.html), each on their own phone or iPad. The game needs a small meeting place on the internet, called the race server. Anyone can set up their own, for free, in about ten minutes. You do it once.

You need an email address and a free [GitHub](https://github.com/signup) account.

## Set it up

1. **Make a Cloudflare account.** [Sign up here](https://dash.cloudflare.com/sign-up) with your email and a new password. Open the email Cloudflare sends you and tap the link in it. If you are offered paid plans or asked for a website, skip that. The free plan is enough.
2. **Start the setup.** Tap this button:

   [![Deploy to Cloudflare](https://deploy.workers.cloudflare.com/button)](https://deploy.workers.cloudflare.com/?url=https://github.com/muz4x4/muz-simple-apps/tree/main/relay)
3. **Connect GitHub.** When Cloudflare asks for a Git account, choose GitHub, sign in and allow it. Cloudflare keeps your copy of the server's code there.
4. **Create it.** Leave every box as it is and tap **Create and deploy**. Wait for it to finish, which can take a few minutes.
5. **Open your server.** Tap the address that ends in `.workers.dev`. Do this straight away, because the first person to open it chooses the code.
6. **Choose your switch code.** Use six or more characters that only you know, type it twice, and tap **Save the code and turn on**. The page should say **The relay is ON**.
7. **Tell the game.** Copy the address of that page. In the game, tap **Race friends**, open **Race server**, and paste it in. You only do this on the device that starts races.

Then tap **Start a new race** and **Share the link**. Your friends don't need any of this. The link tells their game where to go.

## Turn racing on and off

Open your server's address, type your code and tap **Turn on** or **Turn off**. Off stops new players at once and ends a running race within about half a minute. Driving alone in the game is not affected.

## Good to know

1. **Cost:** nothing on Cloudflare's free plan. It allows about six hours of six-player racing a day. After that, racing stops until 10 am Brisbane time (midnight UTC).
2. **Privacy:** the server passes messages between the phones in one race. Names are scrambled with the race code, which the server never receives. A race is wiped ten minutes after the last phone leaves.
3. **Your address is not a secret,** but only people with a race code can join your race, and only your code works the switch.
4. **Forgot your code?** Only a scrambled form is kept, so it can't be looked up. In Cloudflare, delete the `muz-4x4-race` Worker and set it up again.
5. **To remove everything,** delete the `muz-4x4-race` Worker in Cloudflare and the `muz-4x4-race` repository in your GitHub.
