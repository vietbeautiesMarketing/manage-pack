import { createContext, useContext, useMemo, useState } from 'react';
import type { ReactNode } from 'react';
import type { Entry, MachineType, Project, Staff, Visit } from '../shared/types.ts';
import { EditEntry } from './components/EditEntry.tsx';
import { EntryForm } from './components/EntryForm.tsx';
import type { EntryStart } from './components/EntryForm.tsx';
import { ProjectForm } from './components/ProjectForm.tsx';
import { PapersForm } from './components/PapersForm.tsx';
import { StaffForm } from './components/StaffForm.tsx';
import { TypeForm } from './components/TypeForm.tsx';
import { VisitForm } from './components/VisitForm.tsx';

type Panel =
  | { kind: 'entry'; start: EntryStart }
  | { kind: 'edit-entry'; entry: Entry }
  | { kind: 'papers'; entry: Entry }
  | { kind: 'visit'; project: Project; visit?: Visit }
  | { kind: 'project'; project?: Project }
  | { kind: 'type'; type?: MachineType }
  | { kind: 'staff'; staff?: Staff };

const PanelContext = createContext<(panel: Panel) => void>(null!);
/** Mở một ngăn nhập liệu từ bất kỳ sheet nào. */
export const useOpenPanel = () => useContext(PanelContext);

export function PanelProvider({ children }: { children: ReactNode }) {
  const [panel, setPanel] = useState<{ panel: Panel; key: number } | null>(null);
  const open = useMemo(() => (p: Panel) => setPanel({ panel: p, key: Date.now() }), []);
  const onClose = () => setPanel(null);
  const p = panel?.panel;
  return (
    <PanelContext.Provider value={open}>
      {children}
      {p?.kind === 'entry' && <EntryForm key={panel!.key} start={p.start} onClose={onClose} />}
      {p?.kind === 'edit-entry' && <EditEntry key={panel!.key} entry={p.entry} onClose={onClose} />}
      {p?.kind === 'papers' && <PapersForm key={panel!.key} entry={p.entry} onClose={onClose} />}
      {p?.kind === 'visit' && <VisitForm key={panel!.key} project={p.project} visit={p.visit} onClose={onClose} />}
      {p?.kind === 'project' && <ProjectForm key={panel!.key} project={p.project} onClose={onClose} />}
      {p?.kind === 'type' && <TypeForm key={panel!.key} type={p.type} onClose={onClose} />}
      {p?.kind === 'staff' && <StaffForm key={panel!.key} staff={p.staff} onClose={onClose} />}
    </PanelContext.Provider>
  );
}
