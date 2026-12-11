/** Só o que o site precisa: comissão, salário e contrato ficam no painel. */
export function toPublicProfessional(p: Record<string, any>) {
  return {
    id: p.id,
    name: p.name,
    specialty: p.specialty,
    photoUrl: p.photoUrl,
    active: p.active,
    services: p.services,
    workingHours: p.workingHours,
    timeOff: p.timeOff,
    works: p.works,
  };
}
