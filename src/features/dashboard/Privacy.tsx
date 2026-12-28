import { href } from '../../app/router';
import { Shell } from '../../ui/shell';
import { tr } from '../../i18n';

const FACTS: [string, string][] = [
  ['Where your work lives', 'Screenshots, projects and snapshots are stored in this browser’s IndexedDB. Your language and view preferences such as snapping are kept in localStorage. Other people who use this browser profile can open them.'],
  ['What leaves your device', 'Nothing you import or create. There is no account, no analytics and no error reporting. The published build also tells the browser to refuse connections to any other site, so a mistake in the code could not send your images elsewhere.'],
  ['How analysis works', 'Colours, boxes and text sizes are measured by ordinary image-processing code running in a background thread of this page. The same image always gives the same result.'],
  ['Working offline', 'After the first visit the app files are kept in the browser cache, so you can open PIXELMIND and your projects without a connection.'],
  ['Removing data', 'Delete a single project from the project list, or everything with “Delete all local data” under the list. Clearing site data in your browser settings removes it too. There is no copy to restore from, so download a project file first if you may need it.'],
  ['Files you download', 'Exports and project files contain the screenshots they came from. Share them with the same care as the originals.'],
];

export function Privacy() {
  return (
    <Shell>
      <article className="max-w-2xl">
        <h1 className="text-3xl font-semibold tracking-tight">{tr('Your screenshots stay here')}</h1>
        <p className="mt-3 text-base text-soft">{tr('PIXELMIND has no server that receives your work. Everything happens inside this browser.')}</p>
        <dl className="mt-10 flex flex-col gap-7">
          {FACTS.map(([term, detail]) => (
            <div key={term}>
              <dt className="font-semibold">{tr(term)}</dt>
              <dd className="mt-1.5 leading-relaxed text-soft">{tr(detail)}</dd>
            </div>
          ))}
        </dl>
        <a href={href.home} className="mt-10 inline-block text-cyan underline underline-offset-4">{tr('Back to projects')}</a>
      </article>
    </Shell>
  );
}
