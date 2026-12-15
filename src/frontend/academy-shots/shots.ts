/**
 * Every screenshot the academy (training site) shows, by key. The PNG for a key is written to
 * `src/academy/public/shots/<key>.png` by `capture.spec.ts`; the academy references it by key.
 *
 * `phone` shots are a member on a Pixel 7; `laptop` shots are an administrator at 1280 × 800.
 */
export type ShotDevice = "phone" | "laptop";

export type Shot = { key: string; device: ShotDevice; title: string };

export const SHOTS: readonly Shot[] = [
  { key: "m-login", device: "phone", title: "Sign in" },
  { key: "m-register", device: "phone", title: "Join the club" },
  { key: "m-get-started", device: "phone", title: "Get started" },
  { key: "m-how-it-works", device: "phone", title: "How it works" },
  { key: "m-my-code", device: "phone", title: "My code" },
  { key: "m-bookings", device: "phone", title: "Bookings" },
  { key: "m-book-sheet", device: "phone", title: "Booking a free slot" },
  { key: "m-booking-detail", device: "phone", title: "A booked game" },
  { key: "m-invites", device: "phone", title: "Invites" },
  { key: "m-inbox", device: "phone", title: "Inbox" },
  { key: "m-wallet", device: "phone", title: "Wallet" },
  { key: "m-buy", device: "phone", title: "Buy minutes" },
  { key: "m-activity", device: "phone", title: "Wallet activity" },
  { key: "m-profile", device: "phone", title: "Profile" },
  { key: "m-results", device: "phone", title: "My results" },

  { key: "a-overview", device: "laptop", title: "Admin overview" },
  { key: "a-members", device: "laptop", title: "Members" },
  { key: "a-member-detail", device: "laptop", title: "A member" },
  { key: "a-member-wallet", device: "laptop", title: "A member's wallet" },
  { key: "a-groups", device: "laptop", title: "Groups" },
  { key: "a-packages", device: "laptop", title: "Packages" },
  { key: "a-bookings", device: "laptop", title: "Bookings" },
  { key: "a-transactions", device: "laptop", title: "Transactions" },
  { key: "a-reports", device: "laptop", title: "Reports" },
  { key: "a-control-board", device: "laptop", title: "Control board" },
  { key: "a-faults", device: "laptop", title: "Faults" },
  { key: "a-devices", device: "laptop", title: "Devices" },
  { key: "a-doors", device: "laptop", title: "Doors" },
  { key: "a-changes", device: "laptop", title: "Change record" },
  { key: "a-schedules", device: "laptop", title: "Schedules" },
  { key: "a-courts", device: "laptop", title: "Courts" },
  { key: "a-settings", device: "laptop", title: "Settings" },
  { key: "a-webhooks", device: "laptop", title: "Webhooks" },
  { key: "a-results", device: "laptop", title: "Results" },
];
