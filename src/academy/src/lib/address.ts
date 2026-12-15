/** The first app address a "Starts at" line names, e.g. "Bookings (`/bookings`)" → "/bookings". */
export function addressIn(startsAt: string): string | undefined {
  return /`(\/[^`\s]*)`/.exec(startsAt)?.[1];
}
