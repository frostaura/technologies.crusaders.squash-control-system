# Players

This path is for a member of the club who plays squash and uses the app on their phone. It starts before you have an account and ends with you booking courts with partners, switching the lights on with your code, keeping your minutes in order and keeping a record of your results. Court time is counted in whole minutes: you buy a package of minutes in rand, a booking costs exactly its playing time, and your wallet shows what you have left. By the end you will be able to do everything a member can do in the app without asking the desk.

## Joining the club

From applying for an account to your first look around the app.

### PLY-01 Apply to join the club
- **Who:** Somebody who is a member of the club but has no app account yet
- **Starts at:** Join the club (`/register`), or **"Join the club"** on the front page (`/`)
- **Needs:** Your club membership number, an email address you can open, and a photo of your face
- **Level:** Foundation
- **Learn first:** none
- **What you learn:** You apply once with a photo, confirm your email address, and then wait for a person at the club to approve you.
- **Screen:** `m-register`
- **Steps:**
  1. Open the app and tap **"Join the club"**. The form is titled **"Join the club"** with the line **"Apply for a member account. It takes a minute."**
  2. Fill in **"Full name"**, **"Email"**, **"Membership number"** (**"As issued by the club — it's on your membership card."**) and **"Password"** (**"At least 8 characters."**).
  3. Under **"Photo of yourself"**, tap **"Take or choose a photo"** and pick a clear photo of your face. While it is prepared you see **"Preparing your photo…"**, then **"Photo ready"**.
  4. Tap **"Submit application"**. The screen changes to **"Check your inbox"** with three numbered steps: open the emailed link, the club checks your membership number, and a second email arrives once you are approved.
  5. Open the email and tap its link (`/verify-email/{token}`). The app opens on **"Email confirmed"** and tells you somebody at the club now checks your membership number. Tap **"Back to sign in"**.
  6. Wait for the approval email. The screen says approving **"usually takes a day or two. Nothing else is needed from you in the meantime."**
- **You know it worked when:** The confirmation link shows **"Email confirmed"**, and later the approval email arrives and you can sign in (PLY-02).
- **Variations and refusals:**
  - No photo: **"Please add a photo of yourself — the club uses it to recognise you on court, so an application can't be sent without one."** The photo is mandatory because the booking grid shows other players only your photo and first name.
  - Photo still being prepared when you submit: **"Your photo is still being prepared — give it a second, then submit again."**
  - Field checks: **"Enter your full name as the club knows it."**, **"Enter an email address like name@example.com."**, **"Enter your membership number."**, **"Your password must be at least 8 characters."** Above the button the form sums up: **"One thing needs fixing — it's marked above."** or **"N things need fixing — they're marked above."**
  - Photo refused by the club's system, for example **"The club's system wouldn't accept that image format. Try a different photo — a JPEG or PNG works."** or **"The club's system isn't taking photos for a little while. Try again in an hour."**
  - Reply lost while sending: the failure is followed by **"It may have arrived anyway — check your email for a confirmation link before sending it again."**
  - If the club approved you before you confirmed your email, the confirmation page says **"That's your address confirmed, and the club has already approved your account. You can sign in now."**
  - A link that was already used or has expired: **"That link didn't work"**, with **"Go to sign in"** first and **"Start a new application"** second.
  - Too many opens in a row: **"Too many tries — wait a minute and open the link again"** with **"Try again"**; the link is still good.
- **Where:** `pages/Register.tsx`, `components/PhotoPicker.tsx`, `pages/VerifyEmail.tsx`, `lib/registrationCopy.ts`; `POST /api/v1/uploads/photo`, `POST /api/v1/auth/register`, `POST /api/v1/auth/verify-email/{token}`

### PLY-02 Sign in, and get back in if you forget your password
- **Who:** A member whose account the club has approved
- **Starts at:** Sign in (`/login`)
- **Needs:** An approved account
- **Level:** Foundation
- **Learn first:** PLY-01
- **What you learn:** You sign in with your email and password (or a passkey), and you can set a new password yourself with an emailed link.
- **Screen:** `m-login`
- **Steps:**
  1. Open **"Sign in"**. Enter **"Email"** and **"Password"**, then tap **"Sign in"**.
  2. If this phone has a passkey for your account, tap **"Sign in with a passkey"** at the top instead and confirm with your face, fingerprint or screen lock.
  3. You land on **"My Code"**. The first time, the app takes you to the welcome walk instead (PLY-03).
  4. Forgotten your password? Tap **"Forgot password?"**. On **"Reset your password"** (`/forgot-password`), enter your email and tap **"Send reset link"**.
  5. The screen says **"Check your inbox"**: the link **"works once, and expires in an hour."** Open it to reach **"Choose a new password"** (`/reset-password/{token}`).
  6. Fill in **"New password"** and **"Confirm new password"**, then tap **"Set new password"**. You see **"Password updated"**; tap **"Sign in"**.
- **You know it worked when:** You are on **"My Code"** with your pass showing, or on **"Password updated"** after a reset.
- **Variations and refusals:**
  - Wrong details: **"Email or password is incorrect."**
  - Too many tries: **"Too many sign-in attempts. Wait a minute, then try again."**
  - Email not confirmed yet: **"You haven't confirmed your email address yet. Check your inbox for the link we sent when you registered."**, with **"Resend the confirmation email"**.
  - Still waiting for approval: **"Your account is registered and waiting for the club to approve it. That is somebody checking your membership number by hand, so it usually takes a day or two. You'll get an email the moment it's done."** The club's contact details show under **"Contact the club"**.
  - Suspended: **"Your membership is suspended, so you can't sign in. The club may have emailed you the reason — speak to them to have it restored."**
  - Application not approved: **"Your application wasn't approved, so this account can't be used. …"**
  - Passkey not known: **"That passkey isn't recognised. Sign in with email and password, then add a passkey from your profile."**
  - Session ran out while you were away: **"Your session ended, so we've signed you out. Sign in again to pick up where you left off."**
  - Reset link spent or expired: **"This reset link has expired or has already been used. Request a new one."** Nothing arrived: **"Nothing arrived? Check spam, then ask the club committee — they can issue you a temporary password."**
  - On a temporary password the app sends you to **"Choose your own password"** before anything else (`/change-password`).
  - A welcome sign-in link from the club (`/welcome/:token`) shows **"Signing you in…"**; a spent one says **"That link has already been used"** with **"Sign in"** and **"Email me a reset link"**.
- **Where:** `pages/Login.tsx`, `pages/ForgotPassword.tsx`, `pages/ResetPassword.tsx`, `pages/ChangePassword.tsx`, `pages/Welcome.tsx`, `lib/authCopy.ts`; `POST /api/v1/auth/login`, `POST /api/v1/auth/webauthn/login/options`, `POST /api/v1/auth/webauthn/login`, `POST /api/v1/auth/resend-verification`, `POST /api/v1/auth/forgot-password`, `POST /api/v1/auth/reset-password`, `POST /api/v1/auth/magic-link/{token}`

### PLY-03 Walk through the welcome
- **Who:** A newly approved member signing in for the first time
- **Starts at:** Welcome to the club (`/get-started`) — opened for you after your first sign-in
- **Needs:** An approved account
- **Level:** Foundation
- **Learn first:** PLY-02
- **What you learn:** A short set of steps shows you the one code, passkeys, minutes, booking, installing the app and being findable — and every step can wait.
- **Screen:** `m-get-started`
- **Steps:**
  1. Sign in for the first time. The app opens **"Welcome to the club"**: **"A few things worth setting up now. Every step can wait — skip anything and come back from My Code."**
  2. Read **"You're in"** and tap **"Next"**. **"Step 1 of 7"** above the card shows how far you are.
  3. **"Your one code"** explains that one code opens the door, runs the court box and pays for a court. **"Open My Code"** takes you there.
  4. **"Sign in with your face or fingerprint"**: tap **"Add a passkey"** to let this phone sign you in without a password.
  5. **"Buy minutes"** shows what your wallet holds and has a **"Buy minutes"** button. **"Book your first court"** has **"Book a court"**.
  6. **"Put the app on your home screen"**: tap **"Install the app"**, or follow the iPhone steps (Share, then Add to Home Screen).
  7. **"Members can find you by name"** has the switch for being found when others pick players.
  8. Tap **"Finish"**. You land on **"My Code"**.
- **You know it worked when:** You are on **"My Code"** and the welcome does not open again by itself.
- **Variations and refusals:**
  - **"Skip for now"** on any step leaves the welcome and goes to **"My Code"**; **"Back"** goes one step back.
  - Finishing or skipping without a connection: **"Couldn't reach the club, so this phone remembers it for now."**
  - Passkeys on a browser that cannot make them: **"This browser can't make passkeys. You can add one later from Profile on a phone that can."** A failed add: **"Couldn't add the passkey. Nothing was saved — try again."**
  - A browser that cannot install apps: **"This browser can't install apps. Everything works here in the browser just the same."**
  - Replay it any time from the account menu: **"Replay welcome"**. The **"Using your code"** button on My Code also holds a **"Finish setting up"** checklist (**"Add a passkey"**, **"Buy minutes"**, **"Book your first court"**, **"Install the app"**).
- **Where:** `pages/GetStarted.tsx`, `components/onboarding/FirstRunGate.tsx`, `components/onboarding/steps/*`, `components/onboarding/SetupChecklist.tsx`, `lib/onboarding.ts`, `lib/onboardingCopy.ts`; `POST /api/v1/me/webauthn/register/options`, `POST /api/v1/me/webauthn/register`, `GET /api/v1/me/preferences`, `PUT /api/v1/me/preferences`

### PLY-04 Read How it works
- **Who:** Any member, or anybody thinking of joining
- **Starts at:** How it works (`/how-it-works`) — from the account menu, or **"New here? How it works, step by step"** under **"Using your code"** on My Code
- **Needs:** nothing (the page works signed out too)
- **Level:** Foundation
- **Learn first:** none
- **What you learn:** The whole visit in order: buy minutes, book, come to the club, get in, light the court, play, and what to do when something does not work.
- **Screen:** `m-how-it-works`
- **Steps:**
  1. Open the account menu (your photo, top right) and tap **"How it works"**. The page opens with **"From booking a court to walking off it. Nothing here needs any setting up — your phone and your code are all you bring."**
  2. Read the numbered cards: **"Buy minutes"**, **"Book a court"**, **"Come to the club"**, **"Get in the door"**, **"Turn the lights on at the court box"**, **"While you play"**, **"No booking? Walk up"** and **"If something does not work"**.
  3. At the bottom, tap **"Book a court"** or **"Your code"** to go straight on.
- **You know it worked when:** You can say what happens at the court box with a booking and without one.
- **Variations and refusals:**
  - At a club with no door scanners the **"Get in the door"** card, and the door line under **"If something does not work"**, are left out.
  - Where the club's button labels for the box are not known, the page describes the two rows of buttons by colour rather than naming them.
- **Where:** `pages/HowItWorks.tsx`, `lib/onboardingCopy.ts` (`guideSteps`), `components/shell/AccountMenu.tsx`; `GET /api/v1/me/door`

## Minutes and money

Court time is paid for in minutes. You buy minutes in rand, once, and spend them on courts.

### PLY-05 Check your wallet
- **Who:** A signed-in member
- **Starts at:** Wallet (`/wallet`) — the **"Wallet"** tab, or the minutes figure in the top bar
- **Needs:** nothing
- **Level:** Foundation
- **Learn first:** PLY-02
- **What you learn:** Your balance is a number of minutes, and every movement in or out of it is listed in the ledger.
- **Screen:** `m-wallet`
- **Steps:**
  1. Tap **"Wallet"**. The page **"Wallet"** opens on **"Overview"**.
  2. Read **"Current balance"** — your minutes — and the sentence under it, for example **"Court time is paid in minutes — a booking costs exactly its length. Buy a package in rand whenever you need more."**
  3. Scroll to **"Ledger"**. The line under it says how many movements there are (**"N movements"**, or **"N of M movements"** when there are more).
  4. Read each row: what moved, when and why. **"Times are the club's own."**
  5. Tap **"Show older (N more)"** to load earlier movements.
- **You know it worked when:** The balance at the top matches the latest row in the ledger.
- **Variations and refusals:**
  - Empty wallet: **"You can't book a court until you buy minutes."**, and the button reads **"Buy minutes to start booking"**. Tapping the top-bar figure at zero goes straight to **"Buy minutes"**.
  - Under 60 minutes: **"That's enough for a short game. Buy more before it runs out."**
  - Less than the shortest booking: **"You can't book a court with N minutes — the shortest booking is M minutes. Buy minutes to book."**
  - Shares from partners are held for a while: a held line such as **"12 minutes held until Sat 27 Sep, 20:00"**, explained as **"Shares your partners paid you are held until 48 hours after each game, in case one comes back. They're yours — you just can't spend them yet."**
  - Owing partners: **"N minutes owed back to partners — paid from the next minutes you buy"**.
  - No movements yet: **"No movements yet"** — **"Buy minutes, or wait for the club to add some — every movement lands here."**
  - On a wide screen a **"Last 30 days"** panel shows **"Bought"**, **"Spent"** and **"Net"**, with **"See activity"**.
- **Where:** `pages/Wallet.tsx`, `components/wallet/HeldLine.tsx`, `components/wallet/WalletMiniTotals.tsx`, `components/shell/MinutesChip.tsx`, `lib/walletCopy.ts`; `GET /api/v1/wallet`, `POST /api/v1/wallet/stream-ticket`

### PLY-06 Buy a package of minutes
- **Who:** A signed-in member
- **Starts at:** Buy minutes (`/wallet/buy`) — **"Buy minutes"** on the wallet, or any **"Buy minutes"** prompt
- **Needs:** The club has packages on sale and online payment set up
- **Level:** Foundation
- **Learn first:** PLY-05
- **What you learn:** You pick a package, pay for it once in rand at PayFast, and the minutes land in your wallet and never expire.
- **Screen:** `m-buy`
- **Steps:**
  1. Tap **"Buy minutes"**. The page says **"Pick a package and pay in rand with PayFast. The minutes land in your wallet and never expire."**
  2. Look through the shelf. Your group's own packages come first (**"<group> packages"**, **"Only for <group> members."**), then **"Club packages"**. Each shows its minutes, its price, **"R… an hour"** and, where it applies, **"Saves R… (N%)"**.
  3. Tap a package. **"Your purchase"** shows **"You get"**, **"Price"**, any group discount line and **"You pay"**.
  4. Tap **"Continue to PayFast"** (while it starts: **"Starting your payment…"**). The browser goes to PayFast; pay there.
  5. PayFast sends you back to **"Buying minutes"** (`/wallet/buy/:purchaseId`). While it waits you see **"Waiting for confirmation from PayFast…"** with **"Check again"** and **"View wallet"**.
  6. When it clears the badge reads **"Done"** and the page says **"N minutes added to your wallet."**
- **You know it worked when:** **"Done"** shows on the purchase, and the wallet ledger has a new row for the purchase.
- **Variations and refusals:**
  - Nothing picked: the button reads **"Pick a package"**.
  - A group discount shows as **"N% off club packages — your <group> discount, already in the prices below."**
  - Price changed while the page was open: **"The club changed the price of <package> while this page was open, so nothing was sent to PayFast. It's now R… — press Continue again to pay that."**
  - Package gone: **"That package isn't on your shelf any more, so nothing was sent to PayFast. The list has been refreshed."**
  - Free at your discount: **"At your discount this package costs nothing, so it can't go through PayFast. Ask at the desk and they'll add it for you."**
  - Payments not set up: **"Payments aren't set up for this club yet — please ask an admin. Nothing was charged."**
  - Offline: **"Buying needs a connection. Nothing was sent — try again when you're back online."**
  - No packages: **"No packages to buy yet"** — **"The club hasn't set up any minutes packages. Ask at the desk — they can add minutes for you."**
  - Left PayFast without paying: **"Purchases waiting on PayFast"** lists it with **"Cancel"**; cancelled, it says **"Cancelled. Nothing was charged."** The status page then reads **"You cancelled this payment, so nothing was charged and no minutes were added."**
  - Declined: **"Your bank declined the payment, so nothing was charged. Try again, or use a different card."** with **"Try again"**.
  - Never finished: **"This payment was never finished, so nothing was charged and no minutes were added."**
  - Slow EFT: **"We've stopped checking on this page. PayFast can take a while — …"**; the minutes appear when it clears and an email follows.
  - **"About this purchase"** shows a **"Reference"** to quote to the club if anything looks wrong.
- **Where:** `pages/TopUp.tsx`, `pages/TopUpOpenCheckouts.tsx`, `pages/TopUpStatus.tsx`, `lib/topUpShelf.ts`, `lib/topUpOpen.ts`; `GET /api/v1/minutes/packages`, `POST /api/v1/minutes/purchase`, `GET /api/v1/minutes/purchase/{purchaseId}`, `POST /api/v1/minutes/purchase/{purchaseId}/cancel`

### PLY-07 Look back over your wallet activity
- **Who:** A signed-in member
- **Starts at:** Wallet activity (`/wallet/activity`) — the **"Activity"** tab on the wallet
- **Needs:** nothing
- **Level:** Advanced
- **Learn first:** PLY-05
- **What you learn:** For any period you can see what came in, what went out and how much you played, and download it as a CSV.
- **Screen:** `m-activity`
- **Steps:**
  1. On **"Wallet"**, tap **"Activity"**. The page **"Wallet activity"** says **"What came in, what went out and when you played, for any period."**
  2. Pick a period: **"This month"**, **"Last month"**, **"Last 30 days"**, or set your own dates.
  3. Read the tiles (**"Bought"**, **"Spent"**, **"Refunds (net)"**, **"Time on court"**), then **"Charts"** (**"Wallet balance"**, **"Daily money flow"**, **"My bookings"**).
  4. Under **"Totals"** read **"Penalties"**, **"Adjustments"**, **"Bookings played"** and **"Movements"**; under **"Daily breakdown"** read each day.
  5. Tap **"Download CSV"** to save the period as a file.
- **You know it worked when:** The totals for the period line up with how much your balance moved, as the **"Totals"** note says.
- **Variations and refusals:**
  - A quiet period: **"Nothing to chart in this period."** — **"Pick a longer range, or come back after your next purchase or booking."**, and **"No activity in this window."**
  - Split bookings add **"Shares from/to partners"** and **"What court time cost you, after shares"**.
  - CSV failed: **"Couldn't build that CSV. Try a shorter date range."**
- **Where:** `pages/WalletActivity.tsx`, `components/wallet/WalletNav.tsx`, `components/reports/range.ts`; `GET /api/v1/reports/me/wallet`, `GET /api/v1/reports/me/daily`, `GET /api/v1/reports/me/wallet.csv`

## Booking courts

The grid shows every court for the day; a booking costs exactly its playing minutes.

### PLY-08 Book a court
- **Who:** A signed-in member with minutes in their wallet
- **Starts at:** Bookings (`/bookings`) — the **"Bookings"** tab
- **Needs:** Enough minutes for the slot (PLY-06)
- **Level:** Foundation
- **Learn first:** PLY-06
- **What you learn:** You read the grid, tap a free slot, check the minutes it takes and book it; the minutes leave your wallet at once.
- **Screen:** `m-book-sheet`
- **Steps:**
  1. Tap **"Bookings"**. Choose the day on the strip (**"Choose a day"**) or with **"Jump to a date"**. Each court header says how long a slot is, for example **"15-minute slots"**.
  2. Read the cells: **"Free"**, **"Your court"**, **"Your game"**, other members' photos and first names, **"Closed"**, **"Not open yet"**, **"Your limit"** and **"Club hold"**.
  3. Tap a **"Free"** cell. The sheet **"Book this court"** opens: **"Check the slots and the minutes they take, then book."**
  4. Under **"Who's playing"** leave **"Just me"** (**"You book the court and pay for it, as always."**) and tap **"Continue"**.
  5. On **"Confirm"**, check the slot, **"Total"**, **"Balance now"** and **"Balance after"**, and the line on cancelling, for example **"Cancel more than 2 hours before the start and the full amount comes back; inside 2 hours, 50% is kept. Once the lights have been on, nothing comes back."** (the figures are the club's own).
  6. Tap **"Book · 45 minutes"** (the button names the minutes). The sheet says **"Court booked"** and **"Your balance is now …"**. Tap **"Done"**.
- **You know it worked when:** The cell reads **"Your court"**, the game is under **"Your upcoming games"**, and your wallet shows a booking charge.
- **Variations and refusals:**
  - Not enough minutes: **"You need N minutes more"** — **"Buy a package, then book — a member's balance can't go below zero."**, with **"Buy minutes"**. On the grid: **"You have no minutes left, so you can't book yet."**
  - Booking a slot that starts inside the cancellation window: **"This starts in 20 minutes — already inside the cancellation window, so cancelling it would keep 50%."**
  - Taken a moment ago: **"Someone just took that slot. The schedule behind this is up to date now — pick another time."**
  - Daily limit: the cell reads **"Your limit"**; a refusal names your booked slots and your limit for that day, counts the games you said yes to, and ends **"Cancel one, or pick another day."**
  - Peak time held for league or senior members: **"… is reserved for league and senior members until … before the slot."**
  - Too far ahead: **"That day isn't open for booking yet. Try a date closer to today."**
  - Suspended: **"Your membership is suspended, so you can't book. Speak to the club to have it restored."**
  - Offline: the grid is the phone's last copy and booking is refused (**"You're offline, so nothing was sent — nothing was booked and no minutes were taken. Try again when you're back online."**).
  - While the club answers nothing leaves the sheet: **"Booking… waiting for the club's answer before this closes."**
  - Tapping another member's booking opens their card (photo, first name, **"Has this court booked"**) — never their email, phone or membership number.
  - After booking, My Code shows **"You're booked. Here's what happens next."** with **"Got it"** and **"Read the whole guide"**.
- **Where:** `pages/Schedule.tsx`, `components/bookings/BookingGrid.tsx`, `components/ScheduleCells.tsx`, `components/bookings/BookSheet.tsx`, `components/bookings/BookSheetFooter.tsx`, `components/bookings/PlayersStep.tsx`, `components/bookings/UpcomingGames.tsx`, `lib/bookingsCopy.ts`, `lib/gridCopy.ts`, `lib/bookingErrors.ts`; `GET /api/v1/schedule?date=…`, `POST /api/v1/bookings/`, `GET /api/v1/me/bookings/upcoming`

### PLY-09 Book several slots at once
- **Who:** A signed-in member
- **Starts at:** Bookings (`/bookings`)
- **Needs:** Enough minutes for every slot you pick
- **Level:** Core
- **Learn first:** PLY-08
- **What you learn:** Selection mode lets you tick several free slots — on one court or several — and book them in one go.
- **Screen:** `m-bookings`
- **Steps:**
  1. Tap the **"Select several slots"** button in the toolbar, or press and hold a free cell. The app says **"Selection on. Choose the free slots you want, then press Book."**
  2. Tap each free slot you want. The bar at the bottom changes from **"Choose free slots"** to a count such as **"3 slots · 45 minutes"**.
  3. Tap **"Book"**. The sheet **"Book 3 slots"** opens; go through **"Who's playing"** and **"Confirm"** as in PLY-08.
  4. Tap **"Book 3 slots · 45 minutes"**. The result says **"All 3 booked"**, or **"3 slots booked in 2 bookings"** when slots next to each other on one court became one booking. Tap **"Done"**.
- **You know it worked when:** Every slot you ticked reads **"Your court"**.
- **Variations and refusals:**
  - **"Clear selection"** (the ×) or **"Stop selecting"** leaves the mode; changing day clears it (**"Selection cleared — you changed day."**).
  - Over your daily limit: **"That's N slots — your daily limit today. Untick one to choose a different time."** (short form: **"Limit reached: N slots today."**).
  - Ticking your own bookings too adds **"Cancel booking"** / **"Cancel N bookings"** to the bar (PLY-10).
  - Some slots not bookable: **"2 slots can't be booked and are left out."**; none: **"None of these slots can be booked right now."**
  - Running out part-way: **"You ran out of minutes part-way, so the rest weren't tried. Buy a package, then try again — the ones already booked won't be charged twice."**
  - Each row of the result says **"Booked"** or **"Not booked"** with its reason, for example **"Someone else just took it."** or **"Not enough minutes."**
- **Where:** `pages/Schedule.tsx`, `lib/useGridInteractions.ts`, `lib/gridSelection.ts`, `components/bookings/BulkResults.tsx`, `lib/bookingsCopy.ts`; `POST /api/v1/bookings/bulk`

### PLY-10 Open a booking and cancel it
- **Who:** The member who booked the court
- **Starts at:** A booking (`/bookings/:bookingId`) — from **"Your upcoming games"**, or tap your **"Your court"** cell on the grid
- **Needs:** A future booking of your own
- **Level:** Core
- **Learn first:** PLY-08
- **What you learn:** Cancelling gives your minutes back in full, less a penalty inside the late-cancellation window, and nothing once someone has checked in.
- **Screen:** `m-booking-detail`
- **Steps:**
  1. Open the booking. The page shows the court and time, **"You organised this game"**, **"Players"**, **"Money"** and **"At the court"**.
  2. Tap **"Cancel booking"**. The sheet **"Cancel this booking?"** says **"Here's what goes back if you cancel now."**
  3. Read the rows: **"Paid"**, any **"Late-cancellation penalty (N%)"**, and **"Back to you"**. Outside the window it says **"Cancelling now is free — every minute goes back to your balance."**
  4. Read **"Cancelling can't be undone. Booking again is a new booking."**, then tap **"Cancel booking"** (or **"Keep booking"** to stop).
  5. The sheet says **"Booking cancelled"** with, for example, **"45 minutes back"**. Tap **"Done"**.
- **You know it worked when:** The booking page says **"You cancelled this game."** and the wallet shows the refund (and any penalty as its own row).
- **Variations and refusals:**
  - Inside the window: **"This is inside the late-cancellation window, so N% is kept as a penalty."**; the result reads **"… back, … penalty kept"**.
  - Already checked in: **"You've checked in to this booking, so it can't be cancelled — the court is yours until it ends. If something's wrong, speak to the club."** If a partner scanned, they are named instead of "You've".
  - A split booking: the line starts **"Cancelling now is free — nothing is kept:"**, names each partner (**"Sam gets their share back"**) and says the rest goes back to your balance; the booking page also says **"Any late-cancellation penalty is yours alone — it isn't split."**
  - Quote not readable: **"Couldn't work out what cancelling costs. You can still cancel — the club works it out — or try again."**
  - Already started: **"That booking has already started, so it can't be cancelled."**
  - Cancelled by the club: **"The club cancelled this game."**, with **"Reason: …"** when one was given.
  - Nobody checked in: **"Nobody checked in, so the court was refunded less the no-show penalty."**
  - Several at once: tick them in selection mode (PLY-09) and tap **"Cancel N bookings"**; the sheet is **"Cancel N bookings?"**
- **Where:** `pages/BookingDetail.tsx`, `components/players/detail/AttendanceAndCancel.tsx`, `components/players/detail/MoneyPanel.tsx`, `components/bookings/CancelSheet.tsx`, `components/bookings/cancelFlow.ts`, `lib/bookingsCopy.ts`, `lib/playersCopy.ts`; `GET /api/v1/bookings/{bookingId}`, `GET /api/v1/bookings/{bookingId}/cancellation-quote`, `POST /api/v1/bookings/{bookingId}/cancel`

## At the court

One code on your phone opens the door and switches the court lights on.

### PLY-11 Switch the court lights on with your code
- **Who:** A signed-in member at the club
- **Starts at:** My Code (`/my-code`) — the **"My Code"** tab, where the app opens
- **Needs:** The club has switched member codes on; this phone has opened My Code once with signal
- **Level:** Foundation
- **Learn first:** PLY-08
- **What you learn:** Your one rotating code, held up to the scanner on the court box, lights your booked court by itself — or lets you pick a free court and pay for the time you use.
- **Screen:** `m-my-code`
- **Steps:**
  1. Open **"My Code"**. Your pass shows your photo, name and a QR code, with **"New code in N seconds"** beside it. The code changes by itself; you never have to do anything about it.
  2. At the court box, which says **SCAN YOUR QR CODE** when idle, tap the code (**"Tap the code to fill the screen"**) and hold your phone to the scanner, about a hand's width away.
  3. The box says it is checking, then greets you with HI and your name.
  4. With a booking, the box knows your court and how long; the lights come on by themselves. There is nothing to press.
  5. Without a booking, press a court button and then a time button on the box. The lights come on straight after, and you are charged for the time you use.
  6. Play. When the time is up the lights go off by themselves.
- **You know it worked when:** The court lights come on and the booking's page shows **"At the court"** with **"Checked in at …"**.
- **Variations and refusals:**
  - Full screen: **"Turn your screen brightness up — scanners read a bright screen best."**
  - No signal at the court: **"Offline — your code still works"**.
  - First time on a new phone with no signal: **"Your code needs signal the first time"**; with signal but the club unreachable: **"Your code needs the club the first time"**, with **"Try again"**.
  - Signed out: **"You're signed out, but your code still works from this phone. Sign in to see your bookings and the door's latest."**
  - Codes not switched on: **"Your club hasn't switched on member codes yet. Ask at the desk if you need to get in or onto a court."**
  - Suspended: **"Your membership is suspended, so your code would not open anything. Speak to the club to have it restored."**
  - Your code also lets you pay for a friend's court at the box, when you choose to; the booking then says **"You paid for this court at the box."** and the organiser is refunded.
  - Checking in is what counts as attendance. A booking nobody checks in on is a no-show and is refunded less the club's no-show penalty.
  - The scanner will not read: turn the brightness right up, fill the screen and hold still. The box sequence itself is firmware and is described here from the in-app guide, *not verified from code* on the device side.
- **Where:** `pages/MyCode.tsx`, `components/member-code/MemberCodePass.tsx`, `components/member-door/FullScreenQr.tsx`, `components/onboarding/WhatsNextCard.tsx`, `lib/myCodeCopy.ts`, `lib/onboardingCopy.ts`; `POST /api/v1/me/code/enrol`, `GET /api/v1/me/code`, `GET /api/v1/me/door`; the box itself talks to the club through the device API (`docs/specs/device-api.md`)

### PLY-12 Get in the club door
- **Who:** A signed-in member at a club with door scanners
- **Starts at:** My Code (`/my-code`)
- **Needs:** The club has door scanners and member codes switched on
- **Level:** Core
- **Learn first:** PLY-11
- **What you learn:** The same code opens the door, and the app can tell you why a door stayed shut and show your own door history.
- **Screen:** `m-my-code`
- **Steps:**
  1. Open **"My Code"** and hold the screen to the small scanner beside the club door, about a hand's width away.
  2. The light turns green and the lock clicks.
  3. To check what happened, tap **"Your door history"**. It opens **"My door history"** on your profile: every time your code was presented at a club door, and what the door decided.
- **You know it worked when:** The door opens, and the latest row in **"My door history"** says the lock was released.
- **Variations and refusals:**
  - The door stayed shut: tap **"The door didn't open"**. **"Let's work out why"** checks **"Your membership"**, **"What this club's doors need"**, **"Your booking"**, **"The door's window"**, **"Your code"** and **"This phone's line to the club"**, each marked **"Passed"**, **"Needs attention"**, **"Failed"** or **"Not what decides it here"**.
  - **"Can't get in?"** shows the club's contact details.
  - Empty history: **"Nothing has been recorded against your codes at a club door. …"**
  - **"\"Lock released\" means the door's board reported that it released the lock."** — nothing in the app says the door was pushed.
  - A door that decided from its own downloaded list: **"From the door's own list — it couldn't reach the club at the time."**
  - At a club with no doors none of this is shown.
- **Where:** `pages/MyCode.tsx`, `components/member-door/DoorSection.tsx`, `components/member-door/SelfDiagnosis.tsx`, `components/member-door/DoorHistoryCard.tsx`, `lib/memberDoorCopy.ts`; `GET /api/v1/me/door`, `GET /api/v1/me/door/history`

## Playing with partners

Up to four players on a court, two a side, with the cost split between you in whole minutes.

### PLY-13 Book with partners and split the cost
- **Who:** A signed-in member booking a court
- **Starts at:** Bookings (`/bookings`) — tap a **"Free"** cell
- **Needs:** Enough minutes to pay for the whole court now
- **Level:** Core
- **Learn first:** PLY-08
- **What you learn:** You pay for the whole court at booking; each partner is asked for a share, and their share comes to you as they accept.
- **Screen:** `m-book-sheet`
- **Steps:**
  1. Tap a **"Free"** cell. Under **"Who's playing"** choose **"With other players"** (**"Add an opponent, a partner, or both — then split the cost between you."**).
  2. Tap **"Add your partner"** or **"Add an opponent"**. The picker (**"Find a player"**) has **"Favourites"**, **"Recent"**, **"Members"**, **"Link"** and **"Guest"**.
  3. Pick a member, or tap **"Add an open seat"** (**"Anyone with the link can take this seat."**), or type a guest's name and tap **"Add guest"** (**"Guests pay nothing in the app — you're covering them."**). Tap **"Continue"**.
  4. On **"Split"**, choose **"How to split"**: **"Equal"**, **"Ratio"** or **"Amount"**. The bar shows **"What each player is asked for"**. Tap **"Continue"**.
  5. On **"Confirm"**, read the sentence, for example **"You pay 1 hour now; Sam and Alex are asked for 15 minutes each."**, then tap the **"Book · …"** button.
  6. Each open seat has its own link: tap **"Share the invite link"** now (**"it's shown only once"**). Tap **"See the booking"** or **"Done"**.
- **You know it worked when:** The booking page lists your partners as **"Invited"**, and under **"Money"** shows **"Shares not paid yet"**.
- **Variations and refusals:**
  - Nobody added: **"Nobody added yet — Continue books the court for just you, and you pay all of it."**
  - **"Equal"**: **"Everyone who pays gets the same share in whole minutes. You take any odd minute."** **"Amount"**: **"Ask each player for a number of minutes. You cover whatever is left."**
  - Search needs two letters: **"Type at least two letters of their name."** Members who hid themselves do not appear (**"Members who've hidden themselves from this search don't appear here. …"**).
  - All seats filled: **"All four seats are taken."**
  - A partner already at their daily limit: **"Your court is booked, but Sam wasn't added — they've already used their court time for that day. …"**
  - Amounts more than the court: **"The amounts you've asked for add up to more than the court costs."**
  - Shares you receive are held until shares close (**"Shares you receive are held until shares close, in case one comes back."**).
- **Where:** `components/bookings/BookSheet.tsx`, `components/bookings/PlayersStep.tsx`, `components/bookings/SplitStep.tsx`, `components/bookings/PlayersOutcomeView.tsx`, `components/players/PlayerPicker.tsx`, `lib/playersCopy.ts`; `POST /api/v1/bookings/`, `POST /api/v1/bookings/bulk`, `POST /api/v1/players/split-preview`, `GET /api/v1/me/partners/recent`, `GET /api/v1/me/partners/favourites`, `GET /api/v1/members/directory?q=…`

### PLY-14 Look after the players on your booking
- **Who:** The organiser of a booking
- **Starts at:** A booking (`/bookings/:bookingId`)
- **Needs:** A future booking you organised
- **Level:** Advanced
- **Learn first:** PLY-13
- **What you learn:** After booking you can still invite, remind, re-share links, remove players and change the split, and the page shows who has paid.
- **Screen:** `m-booking-detail`
- **Steps:**
  1. Open the booking. **"Players"** (**"Up to four players — two a side."**) shows each seat with its state: **"Invited"**, **"In"**, **"Paid"**, **"Declined"** and so on.
  2. Tap **"Invite a player"** and pick someone. The app says **"Sam is invited. They'll get a notification."**
  3. Tap **"Remind"** on a seat still waiting: **"Reminder sent to Sam. You can remind them N more times today."**
  4. Tap **"Share link"** for an open seat, then **"Make a new link"**. On **"Share this link"**, tap **"Share link"** or **"Copy link"**.
  5. Tap **"Change split"**, adjust it on **"Change the split"**, read **"What saving does"**, and tap **"Save the split"**.
  6. Read **"Money"**: **"Court price"**, **"You paid at booking"**, **"Shares received"**, **"Shares not paid yet"** and **"Your cost"**, then **"Who's paid"** per player.
- **You know it worked when:** Each seat's state and the **"Money"** figures match what you did.
- **Variations and refusals:**
  - **"Remove"** asks **"Remove Sam?"** and says what goes back to them and how your cost changes; confirm with **"Remove"** or keep with **"Keep them"**.
  - A new link stops the old one: **"This makes a new link; the old one stops working. …"**
  - Changing the split: **"Anyone whose share goes up is asked again before anything more is taken. A share that goes down comes back to them."**
  - A partner paid only part: **"N minutes left to cover"** with **"Split what's left"**.
  - Unpaid share: **"Sam hasn't paid yet — their share lapses to you if unpaid by …"**.
  - No more reminders: **"There's nothing to remind them about — they've answered and paid."**
  - Game over or closed: **"This game can't change any more — it has finished, been cancelled, or its shares have closed."**
  - Someone paid at the box: **"Someone else paid for this booking at the court, so its players can't change here."**
- **Where:** `pages/BookingDetail.tsx`, `components/players/detail/OrganiserActions.tsx`, `components/players/detail/PlayerChips.tsx`, `components/players/detail/MoneyPanel.tsx`, `components/players/detail/LeftToCover.tsx`, `lib/playersCopy.ts`; `POST /api/v1/bookings/{bookingId}/players`, `POST /api/v1/bookings/{bookingId}/players/{participantId}/nudge`, `POST /api/v1/bookings/{bookingId}/players/{participantId}/link`, `DELETE /api/v1/bookings/{bookingId}/players/{participantId}`, `PUT /api/v1/bookings/{bookingId}/split`

### PLY-15 Answer an invite to a game
- **Who:** A member another member has asked to play
- **Starts at:** Invites (`/bookings/invites`) — **"N invites waiting"** on Bookings; or an invite link (`/j/:token`, `/invites/:participantId`)
- **Needs:** An invite waiting for you
- **Level:** Core
- **Learn first:** PLY-13
- **What you learn:** Saying yes pays your share from your wallet to whoever booked; saying no is final and costs nothing.
- **Screen:** `m-invites`
- **Steps:**
  1. On **"Bookings"**, tap **"N invites waiting"**. **"Invites"** says **"Games friends have asked you into. Say yes and your share moves to whoever booked the court."**
  2. Tap an invite. **"Join this game?"** shows **"Court"**, **"Players"**, **"When"**, **"Booked by"**, then **"Your share"**, **"Balance now"** and **"Balance after"**.
  3. Read the deadline, for example **"Pay by Thu 1 Oct, 20:45, or it lapses to Sam — no debt either way."**
  4. Tap **"Accept and pay 15 minutes"** (or **"Accept"** when nothing is due now). It says **"You're in"** and **"15 minutes paid to Sam. See you on court."** Tap **"See the booking"**.
  5. To say no, tap **"Decline"**. **"Decline this game?"** warns **"Declining is final — Sam is told, and can't ask you into this game again. Nothing moves: no minutes leave your wallet."** Tap **"Decline for good"** or **"Keep the invite"**.
- **You know it worked when:** The invite leaves the list, and the game appears under **"Your upcoming games"** marked **"You're playing"**.
- **Variations and refusals:**
  - Nothing waiting: **"No invites waiting"**.
  - Short of minutes: **"You need N minutes more to spend to accept this."** — **"Buy a package, then come back — the invite waits for you until it lapses."**, with **"Buy minutes"** (it brings you back to the invite afterwards) or **"Pay the N minutes I have"** (**"Or pay what you have now — the other players decide how to split the rest."**).
  - **"This game counts toward your own daily limit on court."**; over it: **"You can't accept this one while it would break your limit."**
  - Share raised after you said yes: **"Your share went up"** — **"Sam changed the split: your share is now N minutes. Check it and say yes again."**
  - Signed out on a link: **"You've been invited to a game"** — **"Sign in to answer"**, or **"Join the club"** if you are new (the invite waits until you are approved).
  - Link closed: **"This invite has closed — the game was cancelled, or its shares are settled."**; already in: **"You're already on this game."**
  - Cancelled game: **"This game has been cancelled, so there's nothing to answer — nothing was taken from your wallet."**
  - On a game you joined, **"Your share"** on the booking page offers **"Pull out"** (**"You come off the booking and the N minutes you paid come back to you."**) until the time it states.
- **Where:** `pages/Invites.tsx`, `pages/InviteLink.tsx`, `pages/InviteDeepLink.tsx`, `components/players/invites/*`, `components/players/detail/PlayerPanel.tsx`, `lib/playersCopy.ts`; `GET /api/v1/me/invites`, `GET /api/v1/me/invites/{participantId}`, `POST /api/v1/bookings/{bookingId}/players/{participantId}/accept`, `POST /api/v1/bookings/{bookingId}/players/{participantId}/decline`, `POST /api/v1/bookings/{bookingId}/players/{participantId}/withdraw`, `GET /api/v1/invites/{token}`, `GET /api/v1/invites/{token}/preview`, `POST /api/v1/invites/{token}/accept`, `POST /api/v1/invites/{token}/decline`

### PLY-16 Read your notifications
- **Who:** A signed-in member
- **Starts at:** Notifications (`/inbox`) — the bell in the top bar
- **Needs:** nothing
- **Level:** Core
- **Learn first:** PLY-15
- **What you learn:** Invites, shares, game changes and results land in one list, and you can act on each one without leaving it.
- **Screen:** `m-inbox`
- **Steps:**
  1. Tap the bell (**"Notifications"**, with a number when some are unread). The page **"Notifications"** says **"Invites, shares and changes to your games."**
  2. Read the line above the list, for example **"3 unread"**.
  3. Tap a notification. An invite opens with its answer; a share or a game change opens that booking. Tap **"Open it"** to go to its own page.
  4. Tap **"Mark read"** on one, or **"Mark all read"**. The bar then says **"All read"**.
- **You know it worked when:** The bar above the list says **"All read"** and the bell shows no number.
- **Variations and refusals:**
  - Empty: **"Nothing yet — invites, shares and game changes land here."**
  - A question already answered: **"Nothing needed now"** — **"This no longer needs you — the booking has the latest."**
  - Kinds include **"Invite"**, **"Share"**, **"Reminder"**, **"Lapsed share"**, **"Game cancelled"**, **"Game changed"**, **"Reply"**, **"Result to confirm"** and **"New badge"**.
  - Older ones: **"Show more"**; if the list moved on: **"The list moved on while you were reading. Refresh to start from the newest."**
  - Players are also emailed about anything that affects them.
- **Where:** `pages/Inbox.tsx`, `components/inbox/InboxList.tsx`, `components/inbox/InboxRow.tsx`, `components/shell/NotificationBell.tsx`, `lib/playersCopy.ts`, `lib/bellCopy.ts`; `GET /api/v1/me/notifications`, `GET /api/v1/me/notifications/unread-count`, `POST /api/v1/me/notifications/{id}/read`, `POST /api/v1/me/notifications/read-all`

## Your profile and results

What other players see of you, how you sign in, and the record of your games.

### PLY-17 Look after your profile and account
- **Who:** A signed-in member
- **Starts at:** Profile (`/profile`) — account menu, **"Profile"**, then the **"Account"** tab
- **Needs:** nothing
- **Level:** Core
- **Learn first:** PLY-02
- **What you learn:** Your photo and name are what other players see; you can change them, your password and passkeys, who can find you, and end every session if a phone is lost.
- **Screen:** `m-profile`
- **Steps:**
  1. Open the account menu and tap **"Profile"**, then **"Account"**. The page says **"Your photo and name are what other players see on the booking grid and on every booking."**
  2. Under **"Your details"**, tap **"Change photo"** (**"PNG, JPG, WEBP or GIF, up to 5 MB. …"**). You see **"Profile photo updated."**
  3. Edit **"Full name"** and tap **"Save"**: **"Name updated."**
  4. Under **"Password"**, tap **"Change password"**, fill in **"Current password"**, **"New password"** and **"Confirm new password"**, and tap **"Change password"**: **"Password changed."**
  5. Under **"Passkeys"**, give one a name (**"Name this passkey"**) and tap **"Add passkey"**: **"Passkey added."**
  6. Under **"Privacy"**, set **"Let other members find me"**.
  7. Under **"Signed-in devices"**, tap **"Sign out everywhere"** if a phone is lost, read **"Sign out on every device?"**, and confirm.
- **You know it worked when:** The grid and your bookings show your new photo and name, and each change shows its confirmation line.
- **Variations and refusals:**
  - Wrong photo type or size: **"That file isn't a PNG, JPG, WEBP or GIF — pick one of those."**, **"That image is over 5 MB — pick a smaller one."**
  - Name length: **"Your name must be between 2 and 120 characters."**
  - Password: **"That's not your current password. Try again."**, **"Your new password has to be different from your current one."**, **"The two new passwords don't match."**
  - Removing a passkey: **"Remove “iPhone”? You won't be able to sign in with it any more. Your password and other passkeys still work."**
  - Sign out everywhere ends this session too and stops the code on your phone; **"Also remove my passkeys"** is optional. Afterwards: **"You're signed out on every device. Sign in again to get a new member code."**
  - With finding switched off, partners can still add you by invite link or because you have played together.
  - **"My door history"** is on this tab too (PLY-12).
  - **"Sign out"** in the account menu signs out this device only.
- **Where:** `pages/Profile.tsx`, `pages/ChangePassword.tsx`, `components/member-code/SignOutEverywhere.tsx`, `components/players/privacy/*`, `components/shell/AccountMenu.tsx`, `lib/profileCopy.ts`, `lib/authCopy.ts`; `GET /api/v1/me/profile`, `PUT /api/v1/me/profile`, `POST /api/v1/me/photo`, `POST /api/v1/me/password`, `GET /api/v1/me/webauthn/credentials`, `POST /api/v1/me/webauthn/register/options`, `POST /api/v1/me/webauthn/register`, `DELETE /api/v1/me/webauthn/credentials/{id}`, `GET /api/v1/me/preferences`, `PUT /api/v1/me/preferences`, `POST /api/v1/me/sessions/revoke-all`

### PLY-18 Record and confirm a match result
- **Who:** A player on a booking that has been played
- **Starts at:** A booking (`/bookings/:bookingId`), or **"Record the result"** under **"Recent games"** on Bookings
- **Needs:** The court was checked in at the box, your time has started, and at least one other player said yes to the game
- **Level:** Core
- **Learn first:** PLY-11, PLY-15
- **What you learn:** One side records the score; the other side confirms it or says what is wrong, and only then does it count.
- **Screen:** `m-booking-detail`
- **Steps:**
  1. Open the played booking. The **"Result"** card says **"No result recorded yet."** — **"Once you've played, record the score — the other side confirms it."**
  2. Tap **"Record the result"**. On **"Record the result"**, choose **"Match"** (**"Best of 5"** or **"Best of 3"**).
  3. Under **"Who played"**, put each player on **"Side A"** or **"Side B"** (**"Swap sides"** flips them).
  4. Under **"Games"**, enter each game's score until the match is won.
  5. Tap **"Record result"**: **"Result recorded. The other side has been asked to confirm it."**
  6. The other side gets **"Result to confirm"** in Notifications. On **"Is this result right?"** they tap **"Confirm result"**, or **"Something's wrong"**, add a note and tap **"Send to the club"**.
- **You know it worked when:** The result card shows **"Confirmed"**, or **"Confirmed automatically"** if nobody answered in time.
- **Variations and refusals:**
  - Not yet: **"A result can be recorded once the court has been checked in at the box."**, **"A result can be recorded once your court time has started."**, **"A result needs at least one other player to have said yes to this game."**
  - Too late: **"It's too late to record a result for this game."**; cancelled: **"This game was cancelled, so it has no result to record or confirm."**
  - Scoring rules: **"A game is won at 11, or by two clear after 10–all."**, **"A game can't end level."**
  - Lineup: **"Put the players on their sides — one against one, or two against two."**, **"You have to be in the lineup to record a result."**
  - Waiting: **"Waiting for Sam to confirm"**; while it waits the side that recorded it can **"Edit result"** or **"Withdraw result"**.
  - Disputed: **"Disputed — the club will look at it"**. The club may remove it: **"The club removed this result"**.
- **Where:** `components/play/ResultCard.tsx`, `components/play/ResultSheet.tsx`, `components/play/ConfirmResultSheet.tsx`, `components/bookings/RecentGames.tsx`, `lib/playCopy.ts`, `lib/playScore.ts`; `GET /api/v1/bookings/{bookingId}/result`, `POST /api/v1/bookings/{bookingId}/result`, `PUT /api/v1/bookings/{bookingId}/result`, `POST /api/v1/bookings/{bookingId}/result/confirm`, `POST /api/v1/bookings/{bookingId}/result/dispute`, `POST /api/v1/bookings/{bookingId}/result/withdraw`, `GET /api/v1/me/bookings/recent`

### PLY-19 Follow your game and your results
- **Who:** A signed-in member
- **Starts at:** Profile (`/profile`) — the **"My game"** tab; then My results (`/profile/results`)
- **Needs:** nothing (it fills up as you play)
- **Level:** Advanced
- **Learn first:** PLY-18
- **What you learn:** Your own record — court time, streak, stats, form, badges and every result — is private to you and never compared with anyone.
- **Screen:** `m-results`
- **Steps:**
  1. Open **"Profile"**. **"My game"** (**"Only you can see this."**) shows **"Court time this month"**, **"Weekly streak"**, **"Stats"**, **"Form"**, **"Played most with"**, **"Toughest opponents"** and **"Badges"**.
  2. Tap **"Set a monthly goal"**, enter **"Hours a month"** and tap **"Save goal"**: **"Goal saved."**
  3. Tap **"All results"**. **"My results"** lists **"Every match you've recorded or been recorded in — confirmed, waiting, or disputed."**
  4. Under **"Games waiting for a result"** (**"Played in the last 7 days."**), tap **"Record the result"** or **"Confirm the result"** (PLY-18).
  5. Tap **"Show more"** for older results.
- **You know it worked when:** Your confirmed results appear in **"My results"** and in **"Form"**.
- **Variations and refusals:**
  - Nothing yet: **"No results yet"** — **"Record a result on a booking you've played, and it shows here."**
  - Goal range: **"Choose from 0.5 to 100 hours, in quarter hours (0.25, 0.5, 0.75…)."**
  - Streak: **"Play once a week to keep it going."** **"Injury pause"** pauses it without breaking it; when used up: **"Your N pause weeks for … are used — this week counts."**
  - **"Celebrations"** switches the badge and goal moments on or off.
  - Status words: **"Waiting to confirm"**, **"Confirmed"**, **"Disputed"**, **"Removed by the club"**, **"Withdrawn"**.
- **Where:** `pages/Profile.tsx`, `pages/ProfileResults.tsx`, `components/play/MyGameSection.tsx`, `components/play/CourtTimeRing.tsx`, `components/play/GoalSheet.tsx`, `components/play/FormAndPeople.tsx`, `components/play/RecentToRecord.tsx`, `lib/playCopy.ts`; `GET /api/v1/me/play`, `PUT /api/v1/me/play/settings`, `POST /api/v1/me/play/pause`, `DELETE /api/v1/me/play/pause`, `GET /api/v1/me/play/results`, `GET /api/v1/me/bookings/recent`
