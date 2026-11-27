import { useEffect, useState } from 'react';
import { useAction } from '../hooks/useApi';
import { useLgaOptions, useWardOptions, usePuOptions } from '../hooks/useGeoOptions';
import { api } from '../services/api';
import { Modal, Button, Field, Input, Select, Notice } from './ui';

/** Register or edit a field agent (observer or operational supervisor). */
export default function AgentForm({ agent, onClose, onSaved }) {
  const lgas = useLgaOptions();
  const [form, setForm] = useState({});
  const wards = useWardOptions(form.lga);
  const pus = usePuOptions(form.ward);
  const { run, pending } = useAction();
  const isEdit = !!agent?._id;

  useEffect(() => {
    if (agent)
      setForm({
        fullName: agent.fullName || '', agentRef: agent.agentRef || '', type: agent.type || 'observer',
        lga: agent.lga?._id || agent.lga || '', ward: agent.ward?._id || '', pollingUnit: agent.pollingUnit?._id || '',
        phone: agent.phone && !String(agent.phone).includes('•') ? agent.phone : '', email: agent.email && agent.email !== '(restricted)' ? agent.email : '',
      });
  }, [agent]);

  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value, ...(k === 'lga' ? { ward: '', pollingUnit: '' } : k === 'ward' ? { pollingUnit: '' } : {}) }));

  const save = async () => {
    const body = { ...form, ward: form.ward || null, pollingUnit: form.pollingUnit || null };
    if (isEdit) delete body.agentRef;
    else if (!body.agentRef) delete body.agentRef;
    await run(() => (isEdit ? api.patch(`/agents/${agent._id}`, body) : api.post('/agents', body)), { success: isEdit ? 'Agent updated' : 'Field agent registered' });
    onSaved?.();
    onClose();
  };

  return (
    <Modal
      open={!!agent}
      onClose={onClose}
      size="lg"
      title={isEdit ? `Edit agent ${agent.agentRef}` : 'Register field agent'}
      subtitle="Register only authorised field personnel. Contact details are visible to authorised administrators only."
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>Cancel</Button>
          <Button onClick={save} loading={pending} disabled={!form.fullName || !form.lga || (form.type === 'observer' && !form.pollingUnit)}>
            {isEdit ? 'Save changes' : 'Register agent'}
          </Button>
        </>
      }
    >
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Full name" required><Input value={form.fullName || ''} onChange={set('fullName')} /></Field>
        <Field label="Role" required>
          <Select value={form.type} onChange={set('type')} options={[{ value: 'observer', label: 'Authorised field observer' }, { value: 'supervisor', label: 'Operational supervisor' }]} />
        </Field>
        {!isEdit && <Field label="Agent reference" hint="Leave blank to auto-generate (AG-LGA-0001)"><Input value={form.agentRef || ''} onChange={set('agentRef')} /></Field>}
        <Field label="Assigned LGA" required><Select value={form.lga} onChange={set('lga')} placeholder="Select LGA" options={lgas} /></Field>
        <Field label="Assigned ward" required={form.type === 'observer'}><Select value={form.ward} onChange={set('ward')} placeholder="Select ward" options={wards} disabled={!form.lga} /></Field>
        {form.type === 'observer' && (
          <Field label="Assigned polling unit" required><Select value={form.pollingUnit} onChange={set('pollingUnit')} placeholder="Select polling unit" options={pus} disabled={!form.ward} /></Field>
        )}
        <Field label="Phone"><Input value={form.phone || ''} onChange={set('phone')} placeholder="+234…" /></Field>
        <Field label="Email"><Input type="email" value={form.email || ''} onChange={set('email')} /></Field>
      </div>
      <Notice tone="slate" className="mt-4">
        Registering an agent does not record party membership. To let an observer submit reports, create a login for them from the agent record.
      </Notice>
    </Modal>
  );
}
