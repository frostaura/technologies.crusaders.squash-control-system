import { Card, PageTitle, buttonOutline } from "../components/bits";
import { content, flowsOf } from "../lib/content";
import { resetProgress } from "../progress/store";

export function AboutPage() {
  const shots = Object.values(content.shots);
  const captured = shots.filter((s) => s.src).length;
  const flows = content.order.map((id) => content.flows[id]);
  const pictured = flows.filter((f) => f.screen && content.shots[f.screen]?.src).length;
  const built = new Date(content.builtAt);

  return (
    <div className="max-w-prose space-y-6">
      <PageTitle title="About this academy" lede="How it is made, and why you can trust what it says." />
      <Card className="space-y-3 p-5 text-text-secondary">
        <p>
          Every lesson is written from the app's own code: the screens, their words and the refusals they can give.
          The lessons live beside the code in <code className="font-mono text-sm">docs/academy/</code>, and the
          rule is that a change to what a person can do or see changes its lesson in the same change.
        </p>
        <p>
          The pictures are captured, never drawn: the real app is opened in a browser with demo data — a phone for
          players, a laptop for administrators — and each screen is photographed as the site is built.
        </p>
        <p>Your progress — what you have seen and what you have marked done — is kept in this browser only. Nothing is sent anywhere.</p>
      </Card>
      <Card className="p-5">
        <h2 className="text-lg text-text-primary">Coverage</h2>
        <dl className="mt-3 grid grid-cols-2 gap-4 text-sm">
          {content.paths.map((p) => (
            <div key={p.id}><dt className="text-text-muted">{p.title}</dt><dd className="text-2xl font-display font-heading text-text-primary">{flowsOf(p.id).length} lessons</dd></div>
          ))}
          <div><dt className="text-text-muted">Screens captured</dt><dd className="text-2xl font-display font-heading text-text-primary">{captured} of {shots.length}</dd></div>
          <div><dt className="text-text-muted">Lessons with a picture</dt><dd className="text-2xl font-display font-heading text-text-primary">{pictured} of {flows.length}</dd></div>
        </dl>
        <p className="mt-4 text-xs text-text-muted">Built {built.toISOString().slice(0, 16).replace("T", " ")} UTC.</p>
      </Card>
      <Card className="p-5">
        <h2 className="text-lg text-text-primary">Start over</h2>
        <p className="mt-2 text-sm text-text-secondary">Forget every lesson seen and marked done in this browser.</p>
        <button type="button" className={`${buttonOutline} mt-3`}
          onClick={() => { if (window.confirm("Forget all your progress in this browser?")) resetProgress(); }}>
          Clear my progress
        </button>
      </Card>
    </div>
  );
}
