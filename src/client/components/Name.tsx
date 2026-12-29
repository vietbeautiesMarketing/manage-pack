import type { Project } from '../../shared/types.ts';
import { splitMachine, splitName } from '../format.ts';

/** Tên giữ nguyên chữ, chỉ in nhạt phần ai cũng có ("Công ty TNHH…") để phần riêng nổi lên. */
export function ProjectName({ name }: { name: string }) {
  const [common, own] = splitName(name);
  return (
    <span className="name">
      {common && <span>{common}</span>}
      <b>{own}</b>
    </span>
  );
}

export function MachineName({ name }: { name: string }) {
  const [common, own] = splitMachine(name);
  return (
    <span className="name">
      {common && <span>{common}</span>}
      <b>{own}</b>
    </span>
  );
}

/** Tên ở trên, địa chỉ nhỏ ở dưới: đủ để phân biệt các chi nhánh trùng tên. */
export function ProjectCell({ project }: { project: Pick<Project, 'name' | 'address'> }) {
  return (
    <>
      <ProjectName name={project.name} />
      {project.address && <span className="sub">{project.address}</span>}
    </>
  );
}
