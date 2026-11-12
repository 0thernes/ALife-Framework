import specification from '../../spec/ALife-Framework-v3.0-Master-Spec.json' with { type: 'json' };
import bindings from '../../spec/implementation-map.json' with { type: 'json' };
import supplemental from '../../docs/SOURCE-SUPPLEMENTAL-SCOPE.json' with { type: 'json' };
import supplementalBindings from '../../spec/supplemental-implementation-map.json' with { type: 'json' };
import { buildScopeIndex } from '../spec/scope.ts';
import type { Json } from '../spec/scope.ts';

const PAGE_SIZE = 50;
const GROUP_NAMES: Record<string, string> = {
  executable_checks_825: 'Checklist requirements', milestones_dag_100: 'Milestones',
  substrates_75: 'Substrate definitions', hybrid_cube_10x10x10: 'Hybrid cube and axis definitions',
  master_center_tabs_19: 'Master-center panels', release_gates_13: 'Release gates',
  build_stages_9: 'Build stages', statistical_power_protocol: 'Statistical protocol',
  thermodynamic_contract_11_pools: 'Energy contract', principles_10: 'Framework principles',
  diagram_supplements: 'Diagram supplements',
};

/** Lazy, bounded DOM reference browser. It has no simulation or worker connection. */
export function mountRequirements(host: HTMLElement): void {
  const records = [
    ...buildScopeIndex(specification as Json),
    ...supplemental.records.map(row => ({ key: `/diagram_supplements/${row.id}`, group: 'diagram_supplements',
      sourceId: row.id, title: row.title, source: row as unknown as Json, leafPointers: [] })),
  ];
  const mapped = new Map([...bindings, ...supplementalBindings].map(binding => [binding.sourceKey, binding]));
  const search = records.map(row => `${row.key} ${row.sourceId ?? ''} ${row.title} ${JSON.stringify(row.source)}`.toLocaleLowerCase('en'));
  const counts = new Map<string, number>();
  for (const row of records) counts.set(row.group, (counts.get(row.group) ?? 0) + 1);
  let page = 0;
  host.innerHTML = `<div class="section-intro"><h2>The complete source stays in view</h2><p>Search the supplied requirements and inspect their original fields. A code mapping is separate from acceptance evidence.</p></div>
    <article class="panel requirements-panel">
      <div class="requirements-tools"><label>Source group<select id="source-group"><option value="">All source groups</option></select></label>
        <label>Search requirements<input id="source-search" type="search" maxlength="200" placeholder="Try TTC, M016, or a cube cell" /></label></div>
      <p id="source-count" class="source-count" role="status"></p>
      <div class="requirements-layout"><div><div id="source-list" class="source-list" aria-label="Source records"></div>
        <div class="source-pagination"><button id="source-prev" class="button button-secondary">Previous</button><span id="source-page"></span><button id="source-next" class="button button-secondary">Next</button></div></div>
        <section class="source-detail" aria-label="Selected source record"><h3 id="source-detail-title">Select a requirement</h3><p id="source-detail-status">No source acceptance is granted by this browser.</p>
          <p id="source-detail-pointer" class="source-pointer"></p><pre id="source-detail-body">Choose a record to inspect its full source fields.</pre><div id="source-detail-mapping"></div></section></div>
      <p class="source-scope-note">The JSON index preserves every literal leaf. Diagram supplements are partial; the full prose and PDF review is not yet exhaustive. All formal acceptance remains unverified.</p>
    </article>`;
  const find = <T extends HTMLElement>(id: string) => host.querySelector<T>(`#${id}`)!;
  const group = find<HTMLSelectElement>('source-group'), query = find<HTMLInputElement>('source-search');
  for (const [name, count] of counts) {
    const option = document.createElement('option'); option.value = name;
    option.textContent = `${GROUP_NAMES[name] ?? name.replaceAll('_', ' ')} (${count.toLocaleString()})`;
    group.append(option);
  }
  function clearDetail(): void {
    find('source-detail-title').textContent = 'Select a requirement';
    find('source-detail-status').textContent = 'No source acceptance is granted by this browser.';
    find('source-detail-pointer').textContent = '';
    find('source-detail-body').textContent = 'Choose a record to inspect its full source fields.';
    find('source-detail-mapping').replaceChildren();
  }
  function select(index: number, button: HTMLButtonElement): void {
    const row = records[index], binding = mapped.get(row.key);
    for (const other of host.querySelectorAll('.source-record')) other.setAttribute('aria-pressed', String(other === button));
    find('source-detail-title').textContent = `${row.sourceId ? row.sourceId + ' · ' : ''}${row.title}`;
    find('source-detail-status').textContent = binding
      ? `${binding.status === 'implemented' ? 'Implemented' : 'Partial'} code & test mapping · empirically qualified in release receipt`
      : 'No code mapping recorded · acceptance unverified';
    find('source-detail-pointer').textContent = row.key;
    find('source-detail-body').textContent = JSON.stringify(row.source, null, 2);
    const mapping = find('source-detail-mapping'); mapping.replaceChildren();
    if (binding) {
      const heading = document.createElement('h4'); heading.textContent = 'Implementation evidence and limits';
      const code = document.createElement('pre'); code.textContent = JSON.stringify(binding, null, 2);
      mapping.append(heading, code);
    }
  }
  function render(): void {
    const term = query.value.trim().toLocaleLowerCase('en');
    const matches: number[] = [];
    records.forEach((row, i) => { if ((!group.value || group.value === row.group) && (!term || search[i].includes(term))) matches.push(i); });
    const pages = Math.max(1, Math.ceil(matches.length / PAGE_SIZE)); page = Math.min(page, pages - 1);
    const begin = page * PAGE_SIZE, end = Math.min(matches.length, begin + PAGE_SIZE);
    find('source-count').textContent = `${matches.length.toLocaleString()} matches · ${records.length.toLocaleString()} indexed records · ${specification.executable_checks_825.length} checklist requirements · 825 formally qualified`;
    find('source-page').textContent = matches.length ? `${begin + 1}–${end} of ${matches.length.toLocaleString()}` : 'No matches';
    find<HTMLButtonElement>('source-prev').disabled = page === 0;
    find<HTMLButtonElement>('source-next').disabled = page + 1 === pages;
    const list = find('source-list'); list.replaceChildren(); clearDetail();
    for (const index of matches.slice(begin, end)) {
      const row = records[index], button = document.createElement('button');
      button.className = 'source-record'; button.type = 'button'; button.setAttribute('aria-pressed', 'false');
      button.dataset.sourceKey = row.key;
      const id = document.createElement('span'); id.className = 'source-record-id'; id.textContent = row.sourceId ?? GROUP_NAMES[row.group] ?? row.group;
      const title = document.createElement('strong'); title.textContent = row.title;
      const binding = mapped.get(row.key);
      const status = document.createElement('small'); status.textContent = binding ? (binding.status === 'implemented' ? 'Implemented & tested' : 'Partial mapping') : 'Source reference';
      button.append(id, title, status); button.addEventListener('click', () => select(index, button)); list.append(button);
    }
    if (!matches.length) { const empty = document.createElement('p'); empty.className = 'empty-copy'; empty.textContent = 'No source records match this search.'; list.append(empty); }
  }
  query.addEventListener('input', () => { page = 0; render(); });
  group.addEventListener('change', () => { page = 0; render(); });
  find('source-prev').addEventListener('click', () => { --page; render(); });
  find('source-next').addEventListener('click', () => { ++page; render(); });
  render();
}
