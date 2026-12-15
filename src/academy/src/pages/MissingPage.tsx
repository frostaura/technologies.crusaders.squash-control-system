import { href } from "../lib/router";
import { PageTitle, buttonPrimary } from "../components/bits";

export function MissingPage({ what }: { what: string }) {
  return (
    <div className="max-w-prose">
      <PageTitle title="Nothing here" lede={`The academy has no ${what.replace(/^a /, "")}. It may have been renamed.`} />
      <a href={href.home()} className={buttonPrimary}>Go to the academy's home</a>
    </div>
  );
}
