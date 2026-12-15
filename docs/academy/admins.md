# Administrators

This path is for the people who run a club from the admin console: committee members, the desk and whoever looks after the courts and doors. It starts with finding your way around, then takes you through approving and managing members, groups and packages, the money that moves at the desk, bookings made and cancelled on a member's behalf, the courts' lights, boards and doors, and finally the club's settings, records and integrations. By the end you will be able to run a club night from the console, and you will know where every change you make is recorded.

## Finding your way

The console is one Admin tab with its own menu. Everything you change there is recorded against your name.

### ADM-01 Find your way around the admin console
- **Who:** Administrator
- **Starts at:** Overview (`/admin`), reached from the **"Admin"** tab
- **Needs:** You are signed in with admin rights.
- **Level:** Foundation
- **Learn first:** none
- **What you learn:** The Overview tells you what needs you right now, and every other section is one press away from it.
- **Screen:** `a-overview`
- **Steps:**
  1. Press **"Admin"** in the app's main navigation. The **"Overview"** opens, headed **"What needs you right now, and every part of the club’s console."**
  2. Read **"Needs attention"**. Three cards count what is waiting: **"Members"** (for example **"2 membership applications awaiting review"**, with **"Review applications"**), **"Doors"** (**"1 door needs attention"**, with **"Open Doors"**) and **"Faults"** (**"3 faults need attention"**, with **"Open Faults"**). Press a card to go straight to the list behind it.
  3. Read **"Recent alerts"** — **"What every admin was emailed about, newest first — including kinds you have switched off."** Press **"Choose which of these you're emailed about"** to set your own email alerts.
  4. Use **"Console"** (**"Every section, and what it is for."**) or the side menu to move between sections. They are grouped as **"People"** (**"Members"**, **"Groups"**, **"Match results"**), **"Money"** (**"Packages"**, **"Transactions"**, **"Reports"**), **"Courts & hardware"** (**"Control board"**, **"Doors"**, **"Boards"**, **"Faults"**, **"Change record"**, **"Repeating bookings"**, **"Courts"**) and **"Setup"** (**"Settings"**, **"Webhooks"**).
  5. Press **"Refresh overview"** to read everything again.
- **You know it worked when:** The attention cards show counts (or a green line such as **"No applications waiting."**) and the console links open their sections.
- **Variations and refusals:**
  - With nothing waiting anywhere, the cards are replaced by **"All clear"** — **"No applications are waiting, every door is reporting, and no faults need attention."**
  - A card that could not be read says **"Couldn’t read this. That doesn’t mean nothing is waiting."**, and a banner names what failed with **"Try again"**.
  - With no doors yet, the Doors card says **"No doors set up yet."** — **"A door appears here once its board is added under Boards and given a door name."**
  - On a phone the section list is folded behind **"Show every section"** / **"Hide the sections"**, and a section bar replaces the side menu.
  - **"Replay admin tour"** in the account menu replays a short **"Admin tour"** of Overview, Members, Groups, Packages, Transactions, Control board and Settings (`/admin?tour=replay`).
- **Where:** `pages/admin/AdminHome.tsx`, `components/admin/adminNav.ts`, `components/admin/AdminLayout.tsx`, `lib/adminAttention.ts`, `lib/notificationsCopy.ts`, `lib/onboardingCopy.ts`; `GET /api/v1/admin/members`, `GET /api/v1/admin/monitoring/summary`, `GET /api/v1/admin/play/results/disputed/count`, `GET /api/v1/admin/notifications`

### ADM-02 Practise safely in the demo club
- **Who:** Administrator
- **Starts at:** The **"Account menu"**, under **"Club"**
- **Needs:** You are an administrator.
- **Level:** Foundation
- **Learn first:** ADM-01
- **What you learn:** The demo club is a full copy of the app with made-up members, so you can rehearse anything without touching the real club.
- **Steps:**
  1. Open the **"Account menu"**. Under **"Club"** you see **"Live club"** and **"Demo club"**, with the line **"Demo is a full copy of the app with made-up members. Nothing you do there touches the club. "As a member" shows you the app the way a member sees it."**
  2. Choose **"Demo club"**. The menu says **"Opening the demo club. The first visit of the day makes it up, which can take a minute or two…"**
  3. A stripe across the top now reads **"Demo mode"** · **"made-up data"** · **"Nothing here touches the club."** Work through any flow in this path.
  4. To see the member's side, choose **"Demo club, as a member"** (offered only once you are in the demo). The stripe then says **"You are a made-up member here. Nothing touches the club."** with **"Back to admin view"**.
  5. To start the demo again, press **"Reset"** on the stripe and confirm **"Reset the demo"** in **"Reset the demo club?"** (**"Keep it as it is"** backs out).
  6. Press **"Back to live"** to return to the real club.
- **You know it worked when:** The **"Demo mode"** stripe is showing; it disappears when you are back in the live club.
- **Variations and refusals:**
  - **"You're in the live club, so there is no demo data to reset."** — reset only works inside the demo.
  - **"The member view is part of the demo club. Open the demo club first, then choose it again."**
  - Boards cannot connect to the demo: the Boards page says **"Boards can't connect to the demo club, so it has no device key. Switch back to the live club to pair a board."**
- **Where:** `components/demo/DemoModeMenu.tsx`, `components/demo/DemoStripe.tsx`, `components/shell/AccountMenu.tsx`, `lib/demoModeCopy.ts`; `POST /api/v1/admin/mode`, `POST /api/v1/admin/demo/reset`

## Members and groups

Who may play, what they may book, and what they pay for their minutes.

### ADM-03 Approve or reject a new member
- **Who:** Administrator
- **Starts at:** Members, filtered to waiting applications (`/admin/members?status=PendingApproval`)
- **Needs:** Someone has registered and is waiting for approval.
- **Level:** Foundation
- **Learn first:** ADM-01
- **What you learn:** New members cannot book until an admin approves them, and approval is a two-press decision so nobody is let in by a stray click.
- **Screen:** `a-members`
- **Steps:**
  1. On the Overview, press **"Review applications"**. Members opens with the **"Pending"** filter on.
  2. Find the applicant's row. Check the name, email and photo.
  3. Press **"Approve"**. The row shows the consequence — **"Approve {name}? They are emailed a welcome and can book courts and open doors at once."** — above **"Cancel"** and **"Approve"**.
  4. Press **"Approve"** again to confirm. A toast says **"{name} approved."**
  5. To turn someone down instead, press **"Reject"**. In **"Reject {name}'s application?"** write a **"Reason (visible to applicant)"** and press **"Reject application"**. The toast says **"Application rejected."**
- **You know it worked when:** The applicant's status badge changes to **"Active"** (or **"Rejected"**) and the Pending count on the filter drops.
- **Variations and refusals:**
  - An applicant who has not confirmed their email is not approved: **"{name} has not confirmed their email address yet, so they were not approved. Open their record to resend the verification email."** Their row carries **"Unverified"**, and the ⋯ menu offers **"Resend verification email"**.
  - The reject dialog cannot be confirmed without a reason.
  - If the welcome email could not be queued: **"{name} is approved, but the welcome email couldn't be queued. Their membership is active — tell them directly."**
  - From the member's own record the same decision is offered as **"Approve application"** and **"Reject application"** buttons; a rejected applicant can later be approved from ⋯ with **"Approve application"**.
  - With no applications: **"No members match."** — **"Try another name, or show every status."**, with **"Show everyone"**.
- **Where:** `pages/AdminMembers.tsx`, `components/members/RowActions.tsx`, `components/members/MemberDialogs.tsx`, `pages/admin/member/MemberActions.tsx`, `lib/membersCopy.ts`; `POST /api/v1/admin/members/{id}/approve`, `POST /api/v1/admin/members/{id}/reject`

### ADM-04 Find a member and open their record
- **Who:** Administrator
- **Starts at:** Members (`/admin/members`)
- **Needs:** The club has members.
- **Level:** Foundation
- **Learn first:** ADM-03
- **What you learn:** A member's record gathers their balance, groups, bookings, wallet, door history and sign-in in one place, and every desk action starts there.
- **Screen:** `a-member-detail`
- **Steps:**
  1. Type in **"Search members"** (**"Name, email or member no."**) or pick a status under **"Show members"**: **"All"**, **"Pending"**, **"Active"**, **"Suspended"**, **"Rejected"** or **"Admins"**.
  2. Read the table: **"Member"**, **"Email"**, **"Status"**, **"Groups"**, **"Joined"** or **"Last seen"**, **"Balance"** and **"Actions"**. The line above it says, for example, **"212 members in total"**.
  3. Open the row's ⋯ menu (**"More actions for {name}"**) and choose **"View member"**. The record opens beside the list on a wide screen.
  4. Read the header: photo, status, **"Groups"** (with **"Change groups"**), the discount and peak line (for example **"10% off club packages (from Juniors) · peak priority"**) and **"Balance"**. The record's address is `/admin/members/{id}`.
  5. Move between the tabs: **"Overview"** (**"Next bookings"**, **"Last 30 days"** counts and **"Account"**), **"Wallet & ledger"** (`/admin/members/{id}/wallet`), **"Bookings"** (`/admin/members/{id}/bookings`, **"Upcoming"** / **"Past"**), **"Door history"** (`/admin/members/{id}/doors`), **"Night"** (`/admin/members/{id}/night`) and **"Sign-in & access"** (`/admin/members/{id}/access`).
- **You know it worked when:** The member's name and **"Balance"** are at the top of the record and the tabs show their own data.
- **Variations and refusals:**
  - **"Export all members (CSV)"** downloads the list; with a status filter on, it becomes for example **"Export pending members (CSV)"**.
  - The list shows 50 at a time — **"Showing 50 of 212"** with **"Show 50 more"**.
  - A wrong link shows **"No such member"** — **"This club has no member with that link. They may have been removed, or the link belongs to another club."** with **"Back to members"**.
  - A balance below zero is shown in red with **"Overdrawn — their next package pays it back."**
  - **"Door history"** says **"Viewing this history is recorded in the change record — who looked, at whom, and when."** Filter it by **"Period"**, **"Door"** and **"Outcome"**, and download with **"Download CSV"**.
  - If the list cannot be read: **"This is not an empty club — the list could not be read, so nothing below is the club's real membership."**
- **Where:** `pages/AdminMembers.tsx`, `components/members/MembersToolbar.tsx`, `components/members/MembersTable.tsx`, `pages/admin/member/MemberDetailLayout.tsx`, `pages/admin/member/MemberOverview.tsx`, `pages/admin/member/MemberBookings.tsx`, `pages/admin/member/MemberDoors.tsx`, `pages/admin/member/MemberNightTab.tsx`, `lib/membersCopy.ts`, `lib/memberDetailCopy.ts`; `GET /api/v1/admin/members`, `GET /api/v1/admin/exports/members.csv`, `GET /api/v1/admin/members/{id}`, `GET /api/v1/admin/members/{id}/bookings`, `GET /api/v1/admin/members/{id}/doors`, `GET /api/v1/admin/members/{id}/trace`

### ADM-05 Suspend, reactivate, reset or delete a member
- **Who:** Administrator
- **Starts at:** A member's record (`/admin/members/{id}`), ⋯ menu
- **Needs:** The member has a membership.
- **Level:** Core
- **Learn first:** ADM-04
- **What you learn:** Each account action states its consequence before you confirm it, asks you why where the member will be told, and is emailed to the member.
- **Screen:** `a-member-detail`
- **Steps:**
  1. Open the member's ⋯ menu (**"More actions for {name}"**).
  2. To suspend, choose **"Suspend membership"**. Read **"They can't book, buy minutes or open the doors until reactivated. Their minutes and existing bookings are kept, and they are emailed the reason below."**, write the **"Reason"** and press **"Suspend membership"**.
  3. To undo it, choose **"Reactivate membership"** and press **"Reactivate membership"** — **"Everything they had comes back exactly as it was — minutes, bookings and door access."**
  4. For a lost phone, choose **"Reset member code"**. Leave **"Also remove their passkeys"** on, write the **"Reason"** and press **"Reset code"**.
  5. To set a temporary password, choose **"Reset password"** (on the **"Sign-in & access"** tab or the list's ⋯ menu) and confirm **"Reset password"**. The **"Temporary password"** is shown once, so you can read it to them if the email does not arrive.
- **You know it worked when:** The status badge changes (for example to **"Suspended"**) and a toast confirms, such as **"{name} is suspended."** or **"{name}'s code is reset and they're signed out everywhere."**
- **Variations and refusals:**
  - Suspend cannot be confirmed without a reason. A suspended member's record says **"No packages or adjustments until reactivated."**
  - If the email could not be queued, the toast says so, for example **"{name} is suspended, but the email couldn't be queued. They'll find out at the door unless you tell them."**
  - **"Delete member"** opens **"Delete {name}?"**: it first checks what deleting changes, then asks you to **"Type {name} to confirm"**, answer **"Why are they being deleted?"** and, if they still hold minutes, tick the write-off (**"Write off the … left on their balance"**). Bookings not yet started are cancelled and refunded. It cannot be undone.
  - Delete refusals: **"You can't delete your own account. Ask another administrator."**; **"They are the club's only administrator. Make somebody else an administrator first."**; **"They have paid into a game whose organiser can't cover handing it back. Sort that game out on its booking first."**
  - **"Resend verification email"** appears only while their email is unverified.
- **Where:** `pages/admin/member/MemberActions.tsx`, `pages/admin/member/MemberAccess.tsx`, `pages/admin/member/ResetPasswordControl.tsx`, `components/members/DeleteMemberDialog.tsx`, `lib/memberDetailCopy.ts`, `lib/deleteMemberCopy.ts`; `POST /api/v1/admin/members/{id}/suspend`, `POST /api/v1/admin/members/{id}/reactivate`, `POST /api/v1/admin/members/{id}/code/reset`, `POST /api/v1/admin/members/{id}/reset-password`, `GET /api/v1/admin/members/{id}/delete-preview`, `DELETE /api/v1/admin/members/{id}`

### ADM-06 Make someone an administrator
- **Who:** Administrator
- **Starts at:** A member's record, **"Sign-in & access"** tab (`/admin/members/{id}/access`)
- **Needs:** The person is an active member.
- **Level:** Advanced
- **Learn first:** ADM-05
- **What you learn:** Admin rights are granted and removed by another admin, with a reason that is recorded and emailed to every admin.
- **Screen:** `a-member-detail`
- **Steps:**
  1. Under **"Admin rights"** (**"Administrators run the club from this console: members, money, courts, doors and settings."**), switch **"Administrator"** on. You can also choose **"Make administrator"** from the ⋯ menu.
  2. Read **"Make {name} an administrator?"** — they will be able to manage members, sell and adjust minutes, book courts for members even past what their balance covers, open doors and change settings.
  3. Write the **"Reason"** (**"Recorded in the change record and sent in the email."**) and press **"Make administrator"**.
  4. To take rights away, switch it off or choose **"Remove admin rights"**, give a reason and press **"Remove admin rights"**.
- **You know it worked when:** The toast says **"{name} is now an administrator."** and the record shows the **"Admin"** badge.
- **Variations and refusals:**
  - Only an active member can be made an administrator: **"Only an active member can be made an administrator. Approve or reactivate them first."**
  - Admins set in the server's configuration show **"Admin · server config"** and cannot be changed here: **"Set in the server's configuration (Admins:Emails). It can't be removed from here — whoever runs the server changes it there."**
  - Removing your own rights asks you to tick **"Yes — remove my own admin rights"** first.
  - **"You're the last administrator — make someone else an admin first."**
  - **"Say why — the reason is recorded and emailed."**
- **Where:** `components/members/AdminRoleSwitch.tsx`, `components/members/AdminRoleDialog.tsx`, `pages/admin/member/MemberAccess.tsx`, `lib/memberDetailCopy.ts`; `POST /api/v1/admin/members/{id}/admin`

### ADM-07 Set up a group's discount, peak hours and limits
- **Who:** Administrator
- **Starts at:** Groups (`/admin/groups`)
- **Needs:** nothing
- **Level:** Core
- **Learn first:** ADM-01
- **What you learn:** A group sets its members' package discount, peak priority, booking times and limits, and when groups disagree the strictest rule wins.
- **Screen:** `a-groups`
- **Steps:**
  1. Read the standing note: **"When two rules disagree, the strictest one wins. A member in two groups can book only where both allow it. The club-wide limits under Booking apply on top of every group — a group can tighten them and can never lift them."**
  2. Press **"Create a group"** (or **"Edit"** on a group's card).
  3. Under **"Basics"**, fill in **"Name"** and **"Description"** (**"Members see this on the booking grid, so keep it short."**).
  4. Under **"Package discount"**, switch off **"No say on package prices"** and enter **"Discount on club packages (%)"** — **"0 to 100, with at most 2 decimal places. It takes rand off the price; a package's minutes never change."**
  5. Under **"Peak hours"**, choose **"Grants peak priority"**, **"Withholds it"** or **"No say"**.
  6. Under **"Booking times"**, paint the times this group may book, or paint nothing to allow any time the club is open.
  7. Under **"Limits"**, leave **"Use the club's limit for slots a day"** (and minutes a day, days ahead) on, or switch it off and enter the group's own number.
  8. Press **"Create group"** (or **"Save changes"**).
- **You know it worked when:** A toast says **"{name} created."** and the group's card shows chips such as **"10% off packages"** and **"Grants peak"**.
- **Variations and refusals:**
  - A member in several groups gets the lowest discount any of them sets; **"A withhold always wins."** for peak priority.
  - **"Preview week"** shows what a member of the group could book.
  - ⋯ **"Archive group"** needs **"Why are you archiving it?"**; archived groups can be brought back with **"Bring back"**. **"Delete group"** is refused while it has members: archive it instead.
  - Built-in groups carry **"Built in"** and cannot be archived or deleted.
  - Limits: **"The club already has the most groups it can have — 32. Archive one you no longer use."**; **"A group's name has to be between 2 and 64 characters."**; **"A package discount has to be between 0% and 100%, with at most 2 decimal places."**
- **Where:** `pages/AdminGroups.tsx`, `components/groups/GroupEditor.tsx`, `components/groups/GroupCard.tsx`, `components/groups/WeekPainter.tsx`, `components/groups/GroupPreview.tsx`, `lib/groupsCopy.ts`; `GET/POST /api/v1/admin/member-groups`, `PATCH/DELETE /api/v1/admin/member-groups/{id}`, `POST /api/v1/admin/member-groups/preview`

### ADM-08 Put members into groups
- **Who:** Administrator
- **Starts at:** Groups (`/admin/groups`), a group's **"Members"**; or a member's **"Change groups"**
- **Needs:** The group exists and is not archived.
- **Level:** Core
- **Learn first:** ADM-07
- **What you learn:** Moving a member between groups changes what they pay and when they may book, and the app tells you what will change before you save.
- **Screen:** `a-groups`
- **Steps:**
  1. On the group's card, press **"Members"**.
  2. Search **"Add somebody"** (**"Search the club's members"**) and pick one or more people.
  3. Press **"Add {count} members to {group}"**. A result screen lists each person, such as **"{name} — added."**
  4. To work from one member instead, open their record and press **"Change groups"**. In **"Groups for {name}"**, use **"Add a group"**, read **"What changes"**, optionally fill **"Why? (optional)"**, and press **"Put {name} in 2 groups"**.
- **You know it worked when:** The member's record lists the group under **"Groups"** and the toast says **"{name} is in 2 groups now."**
- **Variations and refusals:**
  - **"{name} — already in this group; nothing changed."**
  - **"In no group — the club's standard rules and package prices apply."**
  - **"One of those groups has been archived, so nobody can join it. Take it off and save again."**
  - **"That is more than 500 members in one go. Do it in smaller batches."**
  - A group is changed for a member with **"Take {name} out of {group}"** in the group's list.
- **Where:** `components/groups/GroupMembers.tsx`, `components/members/GroupAssign.tsx`, `lib/groupsCopy.ts`; `POST /api/v1/admin/member-groups/{id}/members`, `DELETE /api/v1/admin/member-groups/{id}/members/{userId}`, `PUT /api/v1/admin/members/{id}/groups`

## Packages and money

Members' minutes are only ever moved by ledger entries. Every movement here lands on the ledger and cannot be deleted.

### ADM-09 Put packages on the shelf
- **Who:** Administrator
- **Starts at:** Packages (`/admin/packages`)
- **Needs:** nothing
- **Level:** Core
- **Learn first:** ADM-07
- **What you learn:** Packages are the minutes members buy, either the club's (at each member's group discount) or a group's own (at the price set, no discount on top).
- **Screen:** `a-packages`
- **Steps:**
  1. Press **"Add package"**. **"Add a package"** opens — **"It goes on sale the moment it is saved."**
  2. Fill **"Name"** (**"What members see on their shelf — e.g. “5 hours”."**), **"Minutes"** (or use **"Fill in hours"**) and **"Price (R)"**.
  3. Choose **"Who can buy it"**: **"Every member (club package)"** or one group.
  4. Optionally set **"Place on the shelf"** and **"Why the change (optional)"**.
  5. Check **"On the shelf"**, which shows the price per hour and what it saves against the smallest package.
  6. Press **"Add package"**.
- **You know it worked when:** The toast says **"{name} added."** and the package appears under **"Every member"** or its group, with **"Per hour"** and **"Saves"**.
- **Variations and refusals:**
  - Edit with **"Edit"**; **"Changes apply to purchases from now on. A checkout already open keeps the price it was shown."** A package's shelf cannot be changed after creation.
  - Retire with **"Retire"**: **"Retire {name}? It leaves every shelf now. Open checkouts still complete at the price they were shown."** Retired packages are under **"Retired"**.
  - At most 50 on sale: **"The club has 50 packages on sale — the most there can be. Retire one to add another."**
  - With none yet: **"No packages yet"** — **"Add the club's first package — members cannot buy minutes until there is one."**
  - **"There is already a package on sale with that name on this shelf. Choose another name."**
- **Where:** `pages/admin/AdminPackages.tsx`, `components/packages/PackageEditor.tsx`, `lib/packagesCopy.ts`; `GET/POST /api/v1/admin/packages`, `PATCH /api/v1/admin/packages/{id}`, `POST /api/v1/admin/packages/{id}/archive`

### ADM-10 Sell a member a package at the desk
- **Who:** Administrator
- **Starts at:** A member's record, **"Wallet & ledger"** tab (`/admin/members/{id}/wallet`), **"Sell package"**; or the members list
- **Needs:** The member is active and there is a package on their shelf.
- **Level:** Core
- **Learn first:** ADM-04, ADM-09
- **What you learn:** A desk sale is money the club took: it adds the package's minutes and counts in the club's revenue.
- **Screen:** `a-member-wallet`
- **Steps:**
  1. Press **"Sell package"**. **"Sell {name} a package"** opens on the **"Package"** step, showing **"{name}'s packages"** at their own price.
  2. Choose a package and press **"Next"**.
  3. On **"Payment"**, choose **"How was it paid?"** — **"Cash paid at the desk"**, **"EFT received"** or **"Card paid at the desk"** — check **"Money received"** and add a **"Note"** such as a receipt number.
  4. On **"Check"**, read **"Balance now"**, **"Package"** and **"Balance after"**, then press **"Sell 5 hours"** (the label names the minutes).
  5. Read the consequence — **"Sell {package} to {name} for R…? This goes on the ledger and cannot be deleted."** — and press **"Sell 5 hours"** again.
- **You know it worked when:** The receipt says **"{package} sold — 5 hours added for {name}."** and the new row appears on **"Wallet & ledger"** (`/admin/members/{id}/wallet`) as **"Package sold at the desk"**.
- **Variations and refusals:**
  - A package that costs this member nothing becomes **"Give {name} a package"**: **"This package costs them nothing, so there is nothing to pay and no money to record."**
  - Entering a different amount warns **"Not their price of R… — the club's revenue shows what you enter here."**
  - **"Nothing to sell yet"** — **"The club has no packages this member can buy. Add one under Packages."**
  - Not offered for other statuses: **"Approve the application before selling them a package."**; **"No packages or adjustments until reactivated."**
  - If the price changed meanwhile, nothing is recorded and you are asked to confirm again.
- **Where:** `components/members/SellPackageSheet.tsx`, `pages/admin/member/MemberDetailLayout.tsx`, `lib/deskMinutesCopy.ts`; `GET /api/v1/admin/minutes/{userId}/packages`, `POST /api/v1/admin/minutes/{userId}/sell`

### ADM-11 Add or take back minutes by hand
- **Who:** Administrator
- **Starts at:** A member's record, **"Wallet & ledger"** tab (`/admin/members/{id}/wallet`), ⋯ **"Adjust minutes"**; or the list's ⋯ menu
- **Needs:** The member is active.
- **Level:** Core
- **Learn first:** ADM-10
- **What you learn:** A goodwill gesture or correction moves minutes with a reason the member reads, and is not revenue.
- **Screen:** `a-member-wallet`
- **Steps:**
  1. Choose **"Adjust minutes"**. **"Add minutes for {name}"** opens on **"Amount"**.
  2. Pick a **"Quick amounts"** button (15, 30, 60 or 120 minutes) or type **"Another amount, in minutes"**. Press **"Take minutes back instead"** to switch direction.
  3. Press **"Next"**. On **"Reason"**, choose one — **"Goodwill — something went wrong"**, **"Correcting a mistake"**, **"Refunded outside the system"** or **"Something else"** — and write **"And why this one?"**.
  4. Optionally name the booking it makes up for under **"For booking (optional)"**.
  5. Press **"Next"**, check **"Balance now"**, **"This"** and **"Balance after"**, then press **"Add 30 minutes"** (or **"Take back …"**) and confirm.
- **You know it worked when:** The sheet says **"Done. {name} now has …"** and the ledger shows an **"Admin adjustment"** row.
- **Variations and refusals:**
  - **"No money changes hands, so this stays out of the club's revenue."**
  - Taking back below zero warns **"That takes them to … — they would owe the club … and cannot book until it is made up."**
  - **"Enter an amount greater than zero. Nothing was changed."**; the most in one movement is 999,999 minutes.
  - To record rand the club gave back for a purchase, choose ⋯ **"Refund or chargeback"** instead: pick the purchase, choose **"The club refunded them"** or **"Their bank charged it back"**, enter **"Rand given back"** and **"Minutes taken back"**, add a **"Note"** and confirm **"Record refund of R…"**. It comes off the club's revenue.
  - **"That purchase did not take rand, so there is nothing to give back. Nothing was recorded."**
- **Where:** `components/members/TopUpSheet.tsx`, `components/members/RelatedBookingField.tsx`, `components/members/ReversePaymentSheet.tsx`, `lib/deskMinutesCopy.ts`, `lib/reversalCopy.ts`; `POST /api/v1/admin/minutes/{userId}/adjust`, `GET /api/v1/admin/minutes/{userId}/reversible`, `POST /api/v1/admin/minutes/{userId}/reverse-payment`

### ADM-12 Read and export the transactions
- **Who:** Administrator
- **Starts at:** Transactions (`/admin/transactions`)
- **Needs:** nothing
- **Level:** Core
- **Learn first:** ADM-11
- **What you learn:** The ledger is every movement of minutes in the club, and the filters live in the address so you can share exactly what you see.
- **Screen:** `a-transactions`
- **Steps:**
  1. Open **"Transactions"** — **"Every movement of minutes across the club — packages bought and sold, charges, refunds, penalties and adjustments."** It opens on the last 30 days.
  2. Set **"From"**, **"To"** and **"Type"** (for example **"Package sold at the desk"**, **"Booking charge"**, **"Late-cancellation penalty"**, **"Admin adjustment"**), or search **"Member or admin name"**.
  3. Read the totals: **"Movements"**, **"Minutes in"**, **"Minutes out"** and **"Net"**.
  4. Press a row to open **"Movement"**: **"When"**, **"Amount"**, **"From → to"**, **"Done by"**, **"Comment"** and **"Open the booking"**.
  5. Press **"Export CSV"** to download what the filters select.
- **You know it worked when:** The toast says, for example, **"84 movements downloaded."** and a `transactions-….csv` file is saved.
- **Variations and refusals:**
  - From a member's **"Wallet & ledger"** tab, **"Open in Transactions"** opens their rows only, marked **"Showing one member’s movements"**.
  - **"No movements match these filters."**
  - **"These dates hold too many movements to total here. Narrow the dates to see the totals."**
  - A very large export stops at the cap: **"… movements downloaded — the file stops there; narrow the dates for the rest."**
  - Older rows load with **"Show more movements"**.
- **Where:** `pages/AdminLedger.tsx`, `components/LedgerTable.tsx`, `components/admin/LedgerDetailSheet.tsx`, `lib/ledgerCopy.ts`, `lib/deskLedger.ts`, `lib/csvExport.ts`; `GET /api/v1/admin/ledger`

### ADM-13 Read the club's reports
- **Who:** Administrator
- **Starts at:** Reports (`/admin/reports`)
- **Needs:** nothing
- **Level:** Core
- **Learn first:** ADM-12
- **What you learn:** Reports total the club's money, minutes, court use and attendance for any period.
- **Screen:** `a-reports`
- **Steps:**
  1. Choose a period with **"From"** and **"To"**, or a quick range: **"This month"**, **"Last month"** or **"Last 30 days"**.
  2. Read **"This period at a glance"**: **"Rand received (net)"**, **"Minutes sold (net)"**, **"Rand per hour sold"** and **"No-show rate"**.
  3. Read **"Sales"**, **"Club minutes — totals"**, the **"Charts"**, **"Utilisation by court"** and **"Daily breakdown"**.
  4. Download with **"Days (CSV)"**, **"Courts (CSV)"** or **"No-shows (CSV)"**.
- **You know it worked when:** The tiles and tables show figures for the period you chose.
- **Variations and refusals:**
  - Free packages are listed separately: **"The club also gave … in free packages — not counted as sold."**
  - **"No bookings in this window."** / **"No activity in this window."**
  - **"Couldn't refresh these figures — they are from the last read. Try Refresh again."**
- **Where:** `pages/admin/AdminReports.tsx`, `components/reports/ReportParts.tsx`, `components/reports/range.ts`, `lib/reportsCopy.ts`; `GET /api/v1/admin/reports/daily`, `GET /api/v1/admin/reports/revenue`, `GET /api/v1/admin/reports/utilisation`, `GET /api/v1/admin/reports/no-shows`, `GET /api/v1/admin/exports/no-shows.csv`

## Courts, schedules and bookings

Booking, cancelling and holding courts on the club's behalf.

### ADM-14 Add a court or hide it from booking
- **Who:** Administrator
- **Starts at:** Courts (`/admin/courts`)
- **Needs:** nothing
- **Level:** Foundation
- **Learn first:** ADM-01
- **What you learn:** Courts are what members book; hiding one stops new bookings without cancelling any.
- **Screen:** `a-courts`
- **Steps:**
  1. Press **"Add court"**. **"Add a court"** — **"Members can book it the moment it is added."**
  2. Enter **"Name"** (**"What members see on the booking grid."**).
  3. Leave **"Members can book this court"** on, and press **"Add court"**.
  4. To change one, press **"Edit"**, change the name or switch **"Members can book this court"** off, and press **"Save court"**.
- **You know it worked when:** The court is listed with **"Bookable"** (or **"Hidden from booking"**), and the count reads for example **"4 bookable · 4 courts"**.
- **Variations and refusals:**
  - **"Hidden from booking — members can’t book it. Nothing already booked on it is cancelled."**
  - **"Give the court a name."**
  - **"No courts yet"** — **"Add the club’s courts so members can book them."**
- **Where:** `pages/admin/AdminCourts.tsx`, `components/settings/CourtSheet.tsx`, `lib/courtsCopy.ts`; `GET/POST /api/v1/admin/courts`, `PATCH /api/v1/admin/courts/{id}`

### ADM-15 Book a court for a member
- **Who:** Administrator
- **Starts at:** A member's record, **"Book for member"** (`/bookings?as={id}`)
- **Needs:** The member is active and a court is free.
- **Level:** Core
- **Learn first:** ADM-04, ADM-14
- **What you learn:** You book on a member's behalf from the ordinary booking grid; their minutes pay, and the booking is recorded as made by you.
- **Steps:**
  1. Press **"Book for member"** (**"Opens Bookings with {name} already chosen as the player."**).
  2. The grid opens with a **"Booking for"** bar: their name, what they **"can spend"**, and **"The grid shows their group's hours; the sheet charges their minutes."**
  3. Choose the slot or slots on the grid. The sheet opens with **"Book as"** set to **"A member"** and **"Member to book for"** filled in.
  4. Check **"{name}'s balance"** and **"After this booking"**, then press the primary button, for example **"Book for {name} · 45 minutes"**.
- **You know it worked when:** The booking appears on the grid and in the member's **"Bookings"** tab under **"Upcoming"**, marked **"Booked by {your name}"**.
- **Variations and refusals:**
  - If the booking takes them below zero, the sheet warns **"This goes below zero"** — **"This takes {name} to … It's recorded in the change record."** Admins may book past a member's balance; members cannot.
  - **"A club hold"** books a court that charges nobody: **"Nobody is charged. The name you write shows on the grid."** (**"Name on the grid"**).
  - **"Book for myself instead"** drops the member and books for you.
  - **"Couldn't read this member's details. The sheet still books for them and shows their figures."**
  - Refusals such as **"Someone else just took it."** and **"That slot has already started."** come from the club's booking rules.
- **Where:** `pages/Schedule.tsx`, `components/bookings/BookingForBar.tsx`, `lib/bookingsCopy.ts`, `lib/membersCopy.ts`; `POST /api/v1/admin/bookings/bulk/quote`, `POST /api/v1/admin/bookings/bulk`

### ADM-16 Cancel a booking for the club
- **Who:** Administrator
- **Starts at:** A member's record, **"Bookings"** tab (`/admin/members/{id}/bookings`)
- **Needs:** The booking is still booked and nobody has checked in.
- **Level:** Core
- **Learn first:** ADM-15
- **What you learn:** A desk cancellation follows the club's rules, the member is told the reason you give, and any late-cancellation penalty can be waived only with that reason.
- **Steps:**
  1. On **"Upcoming"**, press **"Cancel"** on the booking.
  2. Read **"Cancel this booking?"** — **"Paid"**, any **"Late-cancellation penalty (…%)"** and **"Goes back in total"**.
  3. If there is a penalty and you mean to give it back, tick **"Waive the … penalty"** (**"Recorded against your name, with your reason."**).
  4. Write the **"Reason"** (**"Required — the member is told why, and it goes on the club's change record."**).
  5. Press **"Cancel booking"**.
- **You know it worked when:** The sheet says **"Booking cancelled"** and the refund appears on the member's ledger as **"Cancellation refund"**.
- **Variations and refusals:**
  - Without a reason: **"Say why — the member is told the reason, and the club's records keep it."**
  - Once someone has checked in, nothing comes back: **"Someone has already checked in and the lights have been on, so nothing is refunded."**
  - A partner's seat or a court the member paid for at the box is not cancelled from this tab.
  - On a booking's own page (`/bookings/{id}`) the same action sits under **"Cancel for the club"** with **"Cancel booking"**.
  - Past bookings nobody settled are listed on **"Bookings"** (`/admin/bookings`) under **"Never settled"**, each with **"Cancel and refund"** and **"Open member"**; when there are none: **"Every past booking is settled"**.
- **Where:** `pages/admin/member/MemberBookings.tsx`, `components/bookings/CancelSheet.tsx`, `components/bookings/AdminCancelPanel.tsx`, `pages/admin/AdminBookings.tsx`, `lib/bookingsCopy.ts`, `lib/adminCancelCopy.ts`, `lib/unsettledCopy.ts`; `POST /api/v1/admin/bookings/{id}/cancel`, `POST /api/v1/admin/bookings/bulk-cancel`, `GET /api/v1/admin/bookings/unsettled`

### ADM-17 Hold courts with a repeating booking
- **Who:** Administrator
- **Starts at:** Repeating bookings (`/admin/schedules`)
- **Needs:** The courts exist.
- **Level:** Advanced
- **Learn first:** ADM-14
- **What you learn:** A repeating booking holds the same courts at the same time week after week; the app checks every date for clashes before anything is held.
- **Screen:** `a-schedules`
- **Steps:**
  1. Press **"Create a repeating booking"**.
  2. Fill **"A name for this repeating booking, for admins"** and **"What members see on the grid"**.
  3. Choose **"Courts"**, **"Days of the week"**, **"Start time"**, **"End time"**, **"First date"**, **"Last date"** and **"Repeat every how many weeks"**.
  4. Press **"Check these dates"** (the label counts the dates). The app reports whether every slot is free.
  5. If nothing is in the way, press **"Create the hold"**.
- **You know it worked when:** The repeating booking is listed under **"Running now"** and its name shows on the booking grid on those dates.
- **Variations and refusals:**
  - Clashes are listed in a conflict panel; you can leave out dates that cannot be cleared.
  - On its own page (`/admin/schedules/{id}`, opened from the list), a single date can be changed (**"Change the hours of {date}"**) or skipped (**"Skip {date}"**).
  - There is no delete. **"End this repeating booking"** releases the dates still ahead, with **"Reason for ending (kept in the change record)"** and **"End {name}"**.
  - Filter with **"Which ones"**: **"Running now"**, **"Ended"** or **"All of them"**.
- **Where:** `pages/AdminSchedules.tsx`, `pages/AdminScheduleDetail.tsx`, `components/schedules/ScheduleEditor.tsx`, `components/schedules/ConflictPanel.tsx`, `lib/scheduleCopy.ts`; `GET/POST /api/v1/admin/schedules`, `POST /api/v1/admin/schedules/preview`, `POST /api/v1/admin/schedules/{id}/end`, `/api/v1/admin/schedules/{id}/occurrences/{date}`

## Boards, lights and doors

What the court boxes and door gates are doing, and what you can do about it from the desk.

### ADM-18 Watch the control board and switch a court's lights
- **Who:** Administrator
- **Starts at:** Control board (`/admin/monitoring`)
- **Needs:** The club has courts driven by an acknowledged box.
- **Level:** Core
- **Learn first:** ADM-14
- **What you learn:** Each court's tile says what should be happening on it right now, and a switch from here is a free club session the box picks up within about 15 seconds.
- **Screen:** `a-control-board`
- **Steps:**
  1. Open **"Control board"**. The line under the title says whether the board is live.
  2. Read each tile's state: **"SHOULD BE LIT"**, **"WARM-UP"**, **"DUE"**, **"NO-SHOW"**, **"FREE"**, **"HELD"** or **"UNKNOWN"**, with who is on court and how long is left.
  3. To light a free court, press **"Switch on…"**. In **"Switch on {court}?"** (**"Free — nobody is charged. The box picks it up when it next calls in, within about 15 seconds."**) choose **"For how long"** (15, 30, 45 or 60 minutes, or type a number), write **"Why?"**, and press **"Switch on"**.
  4. To end a lit court, press **"Switch off…"**, write **"Why?"** and press **"Switch off"** (or **"Keep it on"**).
  5. Watch the tile: **"Sent — waiting for the box."** becomes **"Switched on — confirmed by the box at …"**.
- **You know it worked when:** The tile shows the confirmed line and **"On by {your name} at … · {reason}"**.
- **Variations and refusals:**
  - Switch-on is not offered while somebody has the court: **"Somebody has this court right now, so it can't be switched on from here — it is theirs."**
  - **"No box the club has acknowledged drives this court, so there is nothing to switch it."**
  - **"This court's box can't be switched off from here — its firmware does not take the command. Use the OFF button at the box, or the wall."**
  - **"A booking starts inside that time — … minutes fit before it."**
  - **"The box did not confirm — check the court."**
  - **"Wall view"** fills the screen with bigger tiles for a wall tablet and hides the switches.
  - Mismatches are called out, for example **"Lights on, nothing booked."**
- **Where:** `pages/monitoring/ControlBoard.tsx`, `components/monitoring/CourtTile.tsx`, `components/monitoring/RemoteLights.tsx`, `lib/monitoringCopy.ts`, `lib/remoteLightsCopy.ts`; `GET /api/v1/admin/control-board`, `POST /api/v1/admin/control-board/stream-ticket`, `POST /api/v1/admin/courts/{n}/lights/on`, `POST /api/v1/admin/courts/{n}/lights/off`

### ADM-19 Resolve a hardware fault
- **Who:** Administrator
- **Starts at:** Faults (`/admin/monitoring/faults`)
- **Needs:** A board has reported a fault.
- **Level:** Core
- **Learn first:** ADM-18
- **What you learn:** Faults stay open until someone marks them resolved and says what they did, so the next person knows what was tried.
- **Screen:** `a-faults`
- **Steps:**
  1. Open **"Faults"** — grouped by board, re-read every few seconds.
  2. Filter with **"Show"** (**"Still open"**, **"Marked resolved"**, **"Everything"**), **"How bad"** (**"Stops people playing"**, **"Works, but worse"**, **"Worth knowing"**) and **"Board"**.
  3. Fix the problem at the court.
  4. Press **"Mark resolved"** on the fault, or tick several and press **"Mark 3 resolved"** (**"Mark it resolved"** for one).
  5. Write **"What did you do?"** (**"Reseated the scanner cable, restarted the box…"**) and confirm.
- **You know it worked when:** A toast says **"Marked resolved."** and the fault leaves the **"Still open"** list.
- **Variations and refusals:**
  - The note is required: **"Say what you did — it is kept with the fault and on the club's change record."**
  - **"Somebody else marked this one resolved while you were deciding."**
  - **"Download CSV"** exports the filtered list.
  - Faults are kept for the number of days set in Settings; one that stops being reported is closed by itself.
- **Where:** `pages/monitoring/MonitoringFaults.tsx`, `lib/deviceFaultCopy.ts`, `lib/monitoringCopy.ts`; `GET /api/v1/admin/monitoring/errors`, `POST /api/v1/admin/monitoring/errors/{id}/resolve`, `POST /api/v1/admin/monitoring/errors/resolve-bulk`, `GET /api/v1/admin/monitoring/errors.csv`

### ADM-20 Set up a new board and look after the device key
- **Who:** Administrator
- **Starts at:** Boards (`/admin/monitoring/devices`)
- **Needs:** You have a board to flash and the club's WiFi details.
- **Level:** Advanced
- **Learn first:** ADM-18
- **What you learn:** A board registers itself with the club's device key; until you name it and set its courts it may switch the wrong lights.
- **Screen:** `a-devices`
- **Steps:**
  1. Under **"Device API key"**, press **"Copy"** and follow **"How to pair a board"**: put the key and WiFi in the firmware, flash it and power it on.
  2. Under **"Connected boards"**, the new box appears named `box-xxxxxx` with **"New — check court numbers"**.
  3. Press **"Edit name and courts"**. Enter **"Name"** and, under **"Courts, by relay"**, pick the court for each relay (**"Relay A is the first output on the box. Assign the courts in the order they are wired."**).
  4. Press **"Save box"**.
  5. Optionally use **"Edit buttons"**, **"Edit screen"** or **"Edit hardware"** for that board's own settings.
- **You know it worked when:** The badge clears, the board shows **"online"**, and its courts appear on the control board.
- **Variations and refusals:**
  - A board that stops calling in shows **"not reporting — last seen …"**.
  - **"Take out of service"** makes the API refuse the box; **"Put back in service"** reverses it. **"Delete board"** only forgets the row — the box re-registers on its next heartbeat.
  - From 12 unnamed boards a warning appears; at 16 **"the club stops registering new boards"**.
  - **"Rotate key"** starts a rotation (**"Start the rotation"**); boards pick the new key up when they next call in and the old key retires by itself. **"Retire the old key now"** asks you to type **"retire the old key"**. **"Restore a key"** is for the club's owner only.
  - **"Send it the club network"** appears for a board set up at its own portal.
  - **"No boards have called in yet."** — **"Flash one with the key above and power it on — it registers itself."**
  - Door gates are listed here but edited on Doors.
- **Where:** `pages/AdminDevices.tsx`, `components/DeviceApiKeyPanel.tsx`, `components/devices/KeyRotationPanel.tsx`, `components/devices/BoardHardware.tsx`, `components/devices/RemoteFixes.tsx`, `lib/deviceV3Copy.ts`, `lib/deviceActivity.ts`; `GET /api/v1/admin/devices`, `PATCH/DELETE /api/v1/admin/devices/{id}`, `GET /api/v1/admin/devices/api-key`, `POST /api/v1/admin/devices/api-key/rotate`, `POST /api/v1/admin/devices/api-key/retire`, `POST /api/v1/admin/devices/api-key/restore`, `/api/v1/admin/devices/network`

### ADM-21 Check, shut and reopen the doors
- **Who:** Administrator
- **Starts at:** Doors (`/admin/monitoring/doors`)
- **Needs:** A door gate has registered.
- **Level:** Core
- **Learn first:** ADM-20
- **What you learn:** Each door shows today's scans and whether it is reporting; shutting a door refuses every scan at once, and the door log says who came in.
- **Screen:** `a-doors`
- **Steps:**
  1. Read each door's tile: its state, signal warnings and today's scans.
  2. Press a door's name to open its page (`/admin/monitoring/doors/{id}`). Under **"Shutting or removing this door"**, press **"Shut this door"**, read the consequence and confirm. **"Reopen this door"** undoes it.
  3. To shut every door at once, use **"Shut all doors"** on the Doors page.
  4. Press **"All scans, all doors"** to open the log (`/admin/monitoring/doors/log`). Filter by **"Door"**, **"When"** (**"Today"**, **"Yesterday"**, **"Last 24 hours"**, **"Last 7 days"**, **"Last 30 days"**, **"A specific day"**) and **"Outcome"** (**"All outcomes"**, **"Lock released"**, **"Refused (any)"** …), and press **"Download CSV"** if you need a file.
  5. On a door's page, press **"Edit this door"** to set **"What the club calls it"** and **"Where this board is"** (**"Save this door"**), and **"Print this door card"** to open the door card (`/admin/monitoring/doors/{id}/card`), then **"Print"** for the cupboard beside the board.
- **You know it worked when:** A shut door shows as shut on its tile, and the log lists scans with their outcome.
- **Variations and refusals:**
  - A door that has also lost the network never hears a shut, and keeps admitting members with a booking from its last saved list for up to six hours.
  - **"Delete this door"** forgets the row; the board re-registers on its next heartbeat, with no name.
  - **"No doors have called in yet."**
  - **"No scans match those filters."** — **"Try a longer time range, or set Outcome back to All outcomes."**
  - **"Door not found"** — **"That door is not on the club's list."**
- **Where:** `pages/AdminDoors.tsx`, `pages/AdminDoorsDetail.tsx`, `pages/AdminDoorsLog.tsx`, `pages/AdminDoorsCard.tsx`, `components/doors/DoorTile.tsx`, `components/doors/DoorShutControl.tsx`, `components/doors/FleetShutPanel.tsx`, `components/doors/GateDetailsEditor.tsx`, `lib/doorsCopy.ts`, `lib/gateCopy.ts`; `GET /api/v1/admin/doors`, `PATCH /api/v1/admin/devices/{id}`, `POST /api/v1/admin/doors/shut-all`, `POST /api/v1/admin/doors/reopen-all`, `GET /api/v1/admin/doors/activity`, `GET /api/v1/admin/doors/activity.csv`

### ADM-22 Read the change record
- **Who:** Administrator
- **Starts at:** Change record (`/admin/monitoring/changes`)
- **Needs:** nothing
- **Level:** Core
- **Learn first:** ADM-05
- **What you learn:** Every admin action lands in the change record the moment it happens, with who did it and why.
- **Screen:** `a-changes`
- **Steps:**
  1. Open **"Change record"** — **"Every admin action, in the order it happened."**
  2. Filter with **"What"** (**"Everything"**, **"Members"**, **"Groups"**, **"Money"**, **"Bookings"**, **"Repeating bookings"**, **"Club settings"**, **"Boards and doors"**, **"Match results"**) and **"When"** (**"Today"**, **"Yesterday"**, **"Last 7 days"**, **"Last 30 days"**).
  3. Press **"Show what changed"** on a row to see the before and after.
  4. Press **"Download CSV"** for a file, and **"Load more"** for older rows.
- **You know it worked when:** The rows match the filters, each naming who acted and when.
- **Variations and refusals:**
  - An empty range means nobody did anything in it: **"Every admin action lands here the moment it happens, so an empty range means nobody did anything in it."**
  - If it could not be read: **"That does not mean nothing happened."**
- **Where:** `pages/monitoring/AdminChangeRecord.tsx`, `components/admin/ChangeDiff.tsx`, `lib/changeRecordCopy.ts`; `GET /api/v1/admin/changes`, `GET /api/v1/admin/changes.csv`

### ADM-23 Trace one member's night
- **Who:** Administrator
- **Starts at:** A person’s night (`/admin/monitoring/night`), or a member's **"Night"** tab (`/admin/members/{id}/night`)
- **Needs:** A question to settle about one member — a disputed charge, a door that did not open, a light that did not come on.
- **Level:** Advanced
- **Learn first:** ADM-21, ADM-22
- **What you learn:** A member's night puts their bookings, door scans and court activity for one day in order, and opening it is itself recorded.
- **Steps:**
  1. Open **"A person’s night"** — **"Choose a member to open their night. It now lives on the member's own page."** Or choose **"Night trace"** from a member's ⋯ menu in the list.
  2. Under **"Which member?"**, search **"Search the club's members"** and choose the member. Their record opens on the **"Night"** tab (`/admin/members/{id}/night`).
  3. Read the notice: **"This shows one member's movements in the club. Opening it is recorded — your name, their name, and the night you looked at — and they can ask to see that record."**
  4. Choose **"Which night?"** — **"Tonight"**, **"Last night"** or a date.
  5. Read the events in order; press **"Show more of this night"** for the rest, and **"Download CSV"** if you need a file.
- **You know it worked when:** The night's events for that member and day are listed, and your look-up appears in the change record.
- **Variations and refusals:**
  - **"Nothing was recorded for {name} on {date}."**
  - The download writes another line in the change record: **"The download has the member's name in it, and it writes another line in the change record saying you took it."**
  - **"Couldn't read the club's members. That is not the same as the club having none — try again."**
  - If the night could not be read: **"Nothing was recorded about this look-up."**
- **Where:** `pages/monitoring/MemberNight.tsx`, `pages/admin/member/MemberNightTab.tsx`, `lib/nightCopy.ts`, `lib/memberDetailCopy.ts`; `GET /api/v1/admin/members/{id}/trace`, `GET /api/v1/admin/members/{id}/trace.csv`

## Settings, reports and integrations

The club's own numbers, its payment account, other systems and match results.

### ADM-24 Change the club's settings
- **Who:** Administrator
- **Starts at:** Settings (`/admin/settings`)
- **Needs:** nothing
- **Level:** Core
- **Learn first:** ADM-14
- **What you learn:** Every configurable number is a club setting, nothing is saved until you press Save changes, and every change is recorded.
- **Screen:** `a-settings`
- **Steps:**
  1. Open **"Settings"** — **"Court schedule, booking limits, penalty policy and court-box behaviour for this club."** Each section shows its current setup in one line.
  2. Open a section, or type in **"Search settings"** (**"Try “peak” or “door” — a setting's name or what it does."**).
  3. Change a value, for example under **"Cancellations & no-shows"**: **"Late-cancel window (minutes)"**, **"Penalty (% of the booking's minutes)"** or **"Grace window (minutes)"**; under **"Bookings"**: **"Reserve window (days ahead)"**, **"Peak hours"** or **"Peak opens to everyone (hours before start)"**; under **"Opening hours"**: **"Day starts"**, **"Day ends"** or a day's own hours.
  4. The save bar shows **"1 unsaved change"**. Press **"Save changes"**.
- **You know it worked when:** **"Settings saved."** appears and the section's summary line shows the new value.
- **Variations and refusals:**
  - **"Discard"** undoes everything since the last save.
  - Leaving with changes asks **"Leave without saving?"**
  - A field that needs fixing blocks the save: **"Can’t save yet"**.
  - **"Someone else saved Settings while you had this page open. Nothing of yours was saved."** with **"Put my value back"** / **"Keep theirs"**.
  - Advanced settings are behind **"Show … advanced settings"**.
  - Under **"Money & packages"**, the **"PayFast account"** panel holds the club's **"Merchant ID"**, **"Merchant key"** and **"Passphrase"**; **"Save the PayFast account"** asks you to confirm whether payments go to the live account or the sandbox. Until it is set up, members can still buy at the desk.
  - Under **"Admin alerts"**, **"Your email alerts"** saves as you switch and changes nothing for other admins.
- **Where:** `pages/AdminSettings.tsx`, `components/settings/SettingsSection.tsx`, `components/settings/SaveBar.tsx`, `components/settings/OperatingHours.tsx`, `components/settings/PayFastPanel.tsx`, `components/settings/YourEmailAlerts.tsx`, `lib/settingsSchema.ts`, `lib/settingsCopy.ts`, `lib/payfastCopy.ts`; `GET/PUT /api/v1/admin/settings`, `GET/PUT /api/v1/admin/payments/payfast`

### ADM-25 Send the club's events to another system
- **Who:** Administrator
- **Starts at:** Webhooks (`/admin/webhooks`)
- **Needs:** A system that can receive HTTP calls.
- **Level:** Advanced
- **Learn first:** ADM-24
- **What you learn:** A webhook endpoint receives the club's events as signed HTTP calls, and its signing secret is shown only once.
- **Screen:** `a-webhooks`
- **Steps:**
  1. Under **"Endpoints"**, press **"New endpoint"**.
  2. In **"New webhook endpoint"**, pick the **"Events"** (for example **"Booking created"**, **"Lights on"**, **"Member approved"**), or **"Any event (*)"**.
  3. Enter the **"URL template"**, using variables from the **"Variable catalogue"**, and a **"Description"**.
  4. Press **"Create endpoint"**.
  5. Copy the secret shown in **"Endpoint created — save this signing secret. It won't be shown again."**
- **You know it worked when:** The endpoint is listed with **"enabled"**, and **"Deliveries"** shows its attempts once an event matches.
- **Variations and refusals:**
  - **"That isn't a URL. It needs a scheme and a host — for example https://example.com/hook."**
  - **"Webhook URLs have to be http:// or https://. Other schemes can't be delivered to."**
  - Private-network addresses are blocked unless the server's allow-list includes them; no admin screen can open one up.
  - A failing endpoint shows **"failures: …"**; the server disables it after repeated failures and it then shows **"disabled"**.
  - ⋯ **"Delete endpoint"** stops it at once and removes its delivery history.
  - **"No deliveries yet"** — **"Once an event matches this endpoint, attempts will appear here."**
- **Where:** `pages/AdminWebhooks.tsx`, `lib/webhooksCopy.ts`; `GET/POST /api/v1/admin/webhooks`, `DELETE /api/v1/admin/webhooks/{id}`, `GET /api/v1/admin/webhooks/{id}/deliveries`

### ADM-26 Decide a disputed match result
- **Who:** Administrator
- **Starts at:** Match results (`/admin/results`)
- **Needs:** A player has disputed a result.
- **Level:** Core
- **Learn first:** ADM-22
- **What you learn:** The club settles disputed results by keeping or removing them, with a reason that goes on the change record.
- **Screen:** `a-results`
- **Steps:**
  1. Open **"Match results"**. The **"Disputed"** tab is first; the others are **"Waiting"**, **"Confirmed"** and **"Removed"**.
  2. Read the result, **"Recorded by {name}"** and **"Disputed by {name}"**.
  3. To let it stand, press **"Keep result"**, write the **"Reason"** and confirm. **"The dispute is closed and the result counts on both players' records."**
  4. To take it off, press **"Remove result"**, write the **"Reason"** and confirm. **"It comes off both players' records at once. Badges already earned stay. The players are told."**
- **You know it worked when:** A toast says **"Result kept."** or **"Result removed."** and the row moves to **"Confirmed"** or **"Removed"**.
- **Variations and refusals:**
  - **"Give a reason — it goes on the change record."**
  - **"Remove result"** is also offered on waiting and confirmed results; **"Keep result"** only on disputed ones.
  - **"No disputed results"** — **"When a player says a result isn't right, it waits here for the club."**
- **Where:** `pages/admin/AdminResults.tsx`, `components/play/admin/ResultRow.tsx`, `lib/playCopy.ts`; `GET /api/v1/admin/play/results`, `POST /api/v1/admin/play/results/{id}/uphold`, `POST /api/v1/admin/play/results/{id}/void`
