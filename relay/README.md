# Muz 4x4 race server

Up to six people can race each other in [Muz 4x4](https://muz4x4.github.io/muz-simple-apps/muz-4x4.html), each on their own phone or iPad. The game needs a small meeting place on the internet, called the race server. Anyone can set up their own, for free, in about ten minutes. You do it once.

You need an email address and a free [GitHub](https://github.com/signup) account.

## Set it up

1. **Make a Cloudflare account.** [Sign up here](https://dash.cloudflare.com/sign-up) with your email and a new password. Open the email Cloudflare sends you and tap the link in it. If you are offered paid plans or asked for a website, skip that. The free plan is enough.
2. **Start the setup.** Tap this button:

   [![Deploy to Cloudflare](https://deploy.workers.cloudflare.com/button)](https://deploy.workers.cloudflare.com/?url=https://github.com/muz4x4/muz-simple-apps/tree/main/relay)
3. **Connect GitHub.** Under **Git account**, tap **New GitHub connection** and sign in.

   ![Cloudflare's setup page, with New GitHub connection marked](help/0-connect.jpg)

   If GitHub asks whether Cloudflare may use your account, tap **Authorize**.

   ![GitHub's permission page, with Authorize marked](help/1-authorise.jpg)

   On the next page, choose **Only select repositories**, pick any one of yours, then tap **Install & Authorize**. That keeps Cloudflare out of your other work. If you have no repositories yet, leave it on **All repositories**.

   ![GitHub's page, with Only select repositories and Install & Authorize marked](help/1-github.jpg)

   If you land on a page headed **Select a repository**, don't pick one. Come back here and tap the button in step 2 again.
4. **Deploy it.** Choose your GitHub name under **Git account**, tick **Create private Git repository**, leave everything else as it is, and tap **Deploy**. It takes about a minute.

   ![Cloudflare's setup page, with Git account, Create private Git repository and Deploy marked](help/2-deploy.jpg)
5. **Find your server's address.** Cloudflare finishes on a page of technical text, which you can ignore. Tap **Domains** at the top. If the switch beside **Production** is off, turn it on. Leave **Preview** off. The Production address, ending in `.workers.dev`, is your server's address.

   ![Cloudflare's Domains page, with the Domains tab, the Production switch and the address marked](help/3-address.jpg)

   A blue **Visit** button then appears. Tap it to open your server's own page.

   ![The same page with Production on and the Visit button marked](help/3-visit.jpg)

   Don't tap **Invite**, which gives someone else access to your Cloudflare account, or **Enable Access**, which would lock your friends out of the race. You invite friends from the game.

   A new address can take a few minutes to work. Open it as soon as it does, because the first person there chooses the code.
6. **Make up your switch code.** Nobody gives you this code. You invent it: six or more characters that only you know. Type it twice and tap **Save the code and turn on**. The page should then say that racing is on.

   ![The race server's own page, with the two code boxes and the button marked](help/4-code.jpg)
7. **Tell the game.** Copy the address of that page. In the game, tap **Race friends**, open **Race server**, and paste it in. You only do this on the device that starts races.

   ![The game's Race friends screen, with the Race server box marked](help/5-game.jpg)

Then tap **Start a new race**. Your friends point a phone camera at the QR code on your screen, or you tap **Share the link** and send it to them. They don't need any of this setup. The code and the link both tell their game where to go.

## Turn racing on and off

Open your server's address, type your code and tap **Turn on** or **Turn off**. Off stops new players at once and ends a running race within about half a minute. Driving alone in the game is not affected.

## Good to know

1. **Cost:** nothing on Cloudflare's free plan. It allows about six hours of six-player racing a day. After that, racing stops until 10 am Brisbane time (midnight UTC).
2. **Privacy:** the server passes messages between the phones in one race. Names are scrambled with the race code, which the server never receives. A race is wiped ten minutes after the last phone leaves.
3. **Your address is in every race link,** so your friends can see it. Cloudflare may build it from the first part of your email address. It lets nobody in by itself: only people with a race code can join your race, and only your code works the switch.
4. **Forgot your code?** Only a scrambled form is kept, so it can't be looked up. In Cloudflare, delete the `muz-4x4-race` Worker and set it up again.
5. **To remove everything,** delete the `muz-4x4-race` Worker in Cloudflare and the `muz-4x4-race` repository in your GitHub.
