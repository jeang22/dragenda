import { Button, Input, DataTable, Icon, ToastRegion, Toast } from '../../src/design-system';
import type { ButtonProps, DataTableColumn, Tone, IconName } from '@studiotime/design-system';

const icon: IconName = 'calendar';
const tone: Tone = 'success';
const props: ButtonProps = { onClick: (event) => event.currentTarget.focus(), disabled: true };
const columns: DataTableColumn<{ id: number; name: string }>[] = [{ key: 'name', header: 'Nome', render: (row) => row.name }];
export const valid = <>
  <Button {...props} icon={icon} variant="secondary">Agendar</Button>
  <Input label="Cliente" value="Ana" onChange={(event) => event.currentTarget.value} />
  <DataTable columns={columns} rows={[{ id: 1, name: 'Ana' }]} />
  <Icon name={icon} title="Agenda" />
  <ToastRegion><Toast tone={tone} title="Agendamento salvo" /></ToastRegion>
</>;
// @ts-expect-error A API pública deve rejeitar variantes não declaradas.
export const invalidVariant = <Button variant="legacy" />;
// @ts-expect-error A API pública deve rejeitar props desconhecidas.
export const invalidProp = <Button unsupported />;
// @ts-expect-error O ícone precisa pertencer ao catálogo preservado.
export const invalidIcon = <Icon name="not-an-icon" />;
