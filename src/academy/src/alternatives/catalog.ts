/**
 * The alternative interfaces, and the one list of capabilities each must answer for.
 *
 * Every capability names the academy lessons that teach it today, and `catalog.test.ts` fails when
 * a lesson exists that no capability names — so a capability the product gains cannot be quietly
 * missing from the comparison. Every concept must say how it does every capability (`how`), and
 * whether that is something you can try in its prototype (`live`) or a described design.
 */

export interface Capability {
  id: string;
  name: string;
  who: "Players" | "Administrators";
  flows: string[];
}

export const CAPABILITIES: Capability[] = [
  { id: "join", name: "Join the club and sign in", who: "Players", flows: ["PLY-01", "PLY-02", "PLY-03", "PLY-04"] },
  { id: "wallet", name: "See and buy minutes", who: "Players", flows: ["PLY-05", "PLY-06", "PLY-07"] },
  { id: "book", name: "Book a court", who: "Players", flows: ["PLY-08", "PLY-09"] },
  { id: "cancel", name: "Open and cancel a booking", who: "Players", flows: ["PLY-10"] },
  { id: "court", name: "Lights on at the court", who: "Players", flows: ["PLY-11"] },
  { id: "door", name: "Get in the club door", who: "Players", flows: ["PLY-12"] },
  { id: "partners", name: "Play with partners, answer invites", who: "Players", flows: ["PLY-13", "PLY-14", "PLY-15"] },
  { id: "notices", name: "Notifications", who: "Players", flows: ["PLY-16"] },
  { id: "profile", name: "Profile and account", who: "Players", flows: ["PLY-17"] },
  { id: "results", name: "Results and your game", who: "Players", flows: ["PLY-18", "PLY-19"] },
  { id: "orient", name: "Find your way, practise safely", who: "Administrators", flows: ["ADM-01", "ADM-02"] },
  { id: "applicants", name: "Approve new members", who: "Administrators", flows: ["ADM-03"] },
  { id: "members", name: "Look after members and admins", who: "Administrators", flows: ["ADM-04", "ADM-05", "ADM-06"] },
  { id: "groups", name: "Groups, discounts and limits", who: "Administrators", flows: ["ADM-07", "ADM-08"] },
  { id: "desk", name: "Packages and money at the desk", who: "Administrators", flows: ["ADM-09", "ADM-10", "ADM-11"] },
  { id: "books", name: "Transactions and reports", who: "Administrators", flows: ["ADM-12", "ADM-13"] },
  { id: "courts", name: "Courts and bookings for the club", who: "Administrators", flows: ["ADM-14", "ADM-15", "ADM-16", "ADM-17"] },
  { id: "boards", name: "Lights, boards and faults", who: "Administrators", flows: ["ADM-18", "ADM-19", "ADM-20"] },
  { id: "doors", name: "The doors", who: "Administrators", flows: ["ADM-21"] },
  { id: "record", name: "The change record, one member's night", who: "Administrators", flows: ["ADM-22", "ADM-23"] },
  { id: "settings", name: "Settings and integrations", who: "Administrators", flows: ["ADM-24", "ADM-25"] },
  { id: "disputes", name: "Disputed results", who: "Administrators", flows: ["ADM-26"] },
];

export interface How { text: string; live: boolean }

export interface Concept {
  id: string;
  name: string;
  tagline: string;
  /** The picture in one sentence, for the gallery card. */
  summary: string;
  idea: string[];
  simpler: string[];
  needs: { name: string; why: string }[];
  tradeoffs: string[];
  how: Record<string, How>;
}

const live = (text: string): How => ({ text, live: true });
const told = (text: string): How => ({ text, live: false });

export const CONCEPTS: Concept[] = [
  {
    id: "ask",
    name: "Ask the club",
    tagline: "No screens to learn. You say what you want, the club answers.",
    summary: "A single conversation. Type or tap “Book me a court tomorrow at 6 with Sam” and the answer arrives as a card you can act on.",
    idea: [
      "There is no menu, no tabs and no console. There is one conversation with the club, for a player and for an administrator alike.",
      "Every answer is a small card with the one or two buttons that finish the job — a slot to book, a package to buy, an applicant to approve, a court to switch on — so nothing is a dead end of text.",
      "Suggestions under the box change with the moment: your code just before your game, an invite waiting, applicants waiting for an administrator.",
    ],
    simpler: [
      "Nothing to find. People who never learn where a screen lives can still do everything, because they only need to say it.",
      "The same place for both roles: an administrator is a member who can ask more things.",
      "It travels: the same conversation can live in WhatsApp, where most club members already are.",
    ],
    needs: [
      { name: "Understanding what people type", why: "The prototype understands a fixed set of phrasings; the product would put a language model behind the same intents, answering only with the club's own actions and cards." },
      { name: "A WhatsApp channel (optional)", why: "Reach members where they already talk; the cards become WhatsApp buttons and lists." },
      { name: "Voice", why: "“Lights on, court two” from the court door with your hands full." },
    ],
    tradeoffs: [
      "Browsing is weaker: seeing the whole week's grid at a glance is easier on a grid than in a chat. The answer here is a “show me the week” card.",
      "People have to trust that the club understood them — every action that moves minutes is confirmed on a card, never done from text alone.",
    ],
    how: {
      join: told("Applying is a short conversation: name, membership number, a selfie, a password. Sign-in is a magic link or a passkey; How it works is simply asking “how does this work?”."),
      wallet: live("“How many minutes do I have?” answers with your balance, your recent activity and the packages at your price, each with a Buy button."),
      book: live("“Court tomorrow at 6” offers the free slots nearest that time; one tap books. Say “90 minutes” or “double” for two slots."),
      cancel: live("“My games” lists what's coming; each card has Cancel, and says what you'll get back before you confirm."),
      court: live("“My code” shows the code for the box; the prototype lets you jump to game time and scan it."),
      door: live("“Open the door” opens it with the same code, unless the club has shut it."),
      partners: live("Say “with Sam” when booking; invites arrive as cards with Join and Can't make it."),
      notices: live("Notifications are messages in the conversation, so nothing hides in a separate inbox."),
      profile: told("“Change my photo” or “add a passkey” opens that one thing as a card."),
      results: live("“I beat Sam 3–1” records it; “how am I doing?” shows your record; a result waiting for you arrives with Confirm and Dispute."),
      orient: live("An administrator sees the same conversation with more suggestions; the demo club is a separate conversation that cannot touch real money."),
      applicants: live("“Who's waiting?” lists applicants with Approve and Turn down (a reason is asked for)."),
      members: live("“Find Pieter” opens a member card: status, minutes, groups, with Suspend, Reactivate and Make admin."),
      groups: live("The member card toggles groups; “groups” lists each group's discount, peak priority and daily cap."),
      desk: live("“Sell Aisha a 10-game pack” or “give Sam 45 minutes for the broken light” — confirmed on a card, with a reason."),
      books: told("“Transactions this month” and “how busy were we?” answer with a summary card and a Download CSV button."),
      courts: live("“Courts” shows each court with Hide or Open; booking for a member is “book Court 1 tomorrow 6pm for Aisha”."),
      boards: live("“Lights” shows every court with an on/off switch; a box fault arrives as a message with Mark resolved."),
      doors: live("“Shut the front door” and “reopen it”, with who came in tonight."),
      record: live("“What changed?” lists the club's change record in plain sentences."),
      settings: live("“Set the late-cancel penalty to 25%” — read back before it is saved. Integrations are described the same way."),
      disputes: live("“Disputes” lists contested results with the scores each side gave and buttons to decide."),
    },
  },
  {
    id: "now",
    name: "One thing at a time",
    tagline: "The app decides what matters right now and shows only that.",
    summary: "A single big card fills the screen — your code before your game, an invite, an applicant to approve. Do it or put it aside, and the next one comes up.",
    idea: [
      "Instead of places to go, the app keeps an ordered stack of things that need you. You only ever see the top one, in large type, with one obvious button.",
      "When the stack is empty you see “All done” — a club that is running itself. That is the success state for an administrator.",
      "Anything you want to start yourself is behind one big button, “I want to…”, which asks one question per screen with large answers to tap.",
    ],
    simpler: [
      "There is never a choice of where to look. Older and less technical members get one sentence and one button.",
      "Administrators work like an inbox to zero, not a console: the hardware fault, the applicant and the dispute come to them.",
      "Big targets, few words, works one-handed at the court door.",
    ],
    needs: [
      { name: "A priority engine", why: "Ranks what needs this person now: a game about to start outranks a low balance, which outranks a suggestion." },
      { name: "Your usual", why: "Suggests the slot you book most (“Tuesday 18:00, Court 2?”) so a regular books in one tap." },
      { name: "Put aside", why: "Remember what someone put aside, and bring it back later or when it becomes urgent." },
    ],
    tradeoffs: [
      "Hard to get an overview — the “Everything” list is the escape hatch, and it must stay.",
      "The priority rules carry the design; a wrong order makes it feel bossy.",
    ],
    how: {
      join: told("Applying is the same one-question-per-screen flow as everything else: name, number, selfie, password, done."),
      wallet: live("A low balance comes up as a card with the packages at your price. “I want to… top up” and “see my minutes” do it any time."),
      book: live("“I want to… play” asks: which day, what time, how long, with whom — one big tap each — and books the first free court."),
      cancel: live("Your next game is a card with Cancel, which says what you get back before it happens."),
      court: live("Just before your game the top card is your code, huge, ready to show the box."),
      door: live("“I want to… open the door” opens it with your code."),
      partners: live("An invite is a card: Join (your share in minutes) or Can't make it. Inviting is the last question when you book."),
      notices: live("Notifications are cards in the stack; reading one puts it away."),
      profile: told("“I want to… change my details” — photo, password, passkeys, one per screen."),
      results: live("After a game the card asks “How did it go?”; a result someone entered against you asks you to confirm it."),
      orient: live("Administrators get the club's cards on top of their own; the demo club is a switch on the “Everything” list."),
      applicants: live("Each applicant is a card with photo, name and membership number: Approve, or Turn down with a reason."),
      members: live("“I want to… find a member” opens their card: minutes, status, groups, with the actions that apply."),
      groups: told("Groups are edited from the member's card and from “Everything”."),
      desk: live("“I want to… sell a package” asks who, then which — with the price they pay."),
      books: told("A weekly “How the club did” card, with a download for the bookkeeper."),
      courts: live("“Everything” lists courts with Hide and Open; booking for a member is the same questions with “for whom” first."),
      boards: live("A box that stops answering becomes the top card with Mark resolved; lights have a switch under “Everything”."),
      doors: live("A shut door stays as a reminder card until it is reopened."),
      record: told("The change record is a list under “Everything”."),
      settings: told("Settings are one per screen with a plain explanation and the current value."),
      disputes: live("A disputed result is a card showing both sides' scores and a button for each."),
    },
  },
  {
    id: "clubhouse",
    name: "The clubhouse",
    tagline: "The club as a place. Tap where you'd walk.",
    summary: "A live floor plan of the club: courts glow when lit, the front door, the desk, your locker and the notice board. Drag the clock to see any time.",
    idea: [
      "The interface is a drawing of the building. Courts, the front door, the desk, the notice board, your locker. You tap the thing you would walk up to in real life.",
      "It is live: a lit court glows, a booked court shows who is on it, a box with a fault shows a warning on that court, and a shut door is drawn shut.",
      "A clock at the bottom drags through the day and the week, so the same picture shows tomorrow at six — tap a free court then to book it.",
    ],
    simpler: [
      "Everyone already knows the building. There is no vocabulary to learn — “Court 3 is dark and has a warning” needs no manual.",
      "One picture serves the player and the administrator; administrators just get more to tap (the desk's in-tray, the boards, the doors).",
      "On a laptop at the desk it doubles as the club's live wall display.",
    ],
    needs: [
      { name: "A layout editor", why: "Each club draws its own building once: where the courts, doors and desk are, so the picture matches the place." },
      { name: "A wall display", why: "A read-only, always-on version for a screen at the club: who's on, what's free next." },
    ],
    tradeoffs: [
      "Every club's building differs, so setup costs something once.",
      "Text-only tasks (the rule book, the logbook) are drawers in the desk rather than places in themselves.",
    ],
    how: {
      join: told("Applying starts at the front door of the picture: “Become a member”."),
      wallet: live("Your locker holds your minutes: balance, activity and the packages at your price."),
      book: live("Drag the clock to when you want to play; tap a free court; pick how long and who with."),
      cancel: live("Tap your game on its court (or in your locker) and Cancel — it says what comes back."),
      court: live("When it's your game, tap your court: your code is shown for the box, and the court lights up in the picture."),
      door: live("Tap the front door to open it with your code."),
      partners: live("Who's playing shows on the court; invites are pinned on the notice board with Join and Can't make it."),
      notices: live("The notice board: invites, results to confirm and news."),
      profile: told("Your locker has a “Me” drawer for photo, password and passkeys."),
      results: live("Pin a result on the notice board; confirm the one pinned for you."),
      orient: live("Administrators see the same building with the desk, boards and doors live; the demo club is a second building."),
      applicants: live("The desk's in-tray: applicants with Approve and Turn down."),
      members: live("The desk's member book: find a member, suspend, reactivate, make admin."),
      groups: live("Groups are tabs in the member book: discount, peak priority and daily cap."),
      desk: live("The desk sells a package to a member and adds or takes back minutes, with a reason."),
      books: told("The desk's ledger drawer: transactions, export, and the reports."),
      courts: live("Tap a court to hide it from booking or open it; book for a member from the court at a time."),
      boards: live("Each court's box is drawn on the court with its state; tap to switch lights or mark a fault resolved."),
      doors: live("Tap a door to shut it or reopen it, and see who came in."),
      record: live("The desk's logbook: the change record, newest first."),
      settings: live("The desk's rule book: penalty, window, how far ahead members can book and the check-in grace, each with − and +. Integrations are described there too."),
      disputes: live("Disputed results are pinned on the notice board for an administrator to decide."),
    },
  },
];

export function conceptById(id: string): Concept | undefined {
  return CONCEPTS.find((c) => c.id === id);
}
