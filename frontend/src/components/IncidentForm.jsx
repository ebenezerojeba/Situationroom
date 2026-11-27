import { useEffect, useState } from 'react';
import { useAuth } from '../context/AuthContext';
import { useAction } from '../hooks/useApi';
import { useLgaOptions, useWardOptions, usePuOptions } from '../hooks/useGeoOptions';
import { api } from '../services/api';
import { Modal, Button, Field, Input, Select, Textarea, Notice } from './ui';
import { INCIDENT_CATEGORY, PRIORITY } from '../utils/format';

/**
 * Documents a new administrative incident. When `fixedPu` is given (field observers),
 * the polling unit is locked to the observer's assignment.
 */
export default function IncidentForm({ open, onClose, onSaved, fixedPu }) {
  const { can } = useAuth();
  const lgas = useLgaOptions(!fixedPu);
  const [form, setForm] = useState({ lga: '', ward: '', pollingUnit: '', category: '', title: '', description: '', priority: 'medium', assignedSupervisor: '' });
  const wards = useWardOptions(fixedPu ? null : form.lga);
  const pus = usePuOptions(fixedPu ? null : form.ward);
  const [supervisors, setSupervisors] = useState([]);
  const { run, pending } = useAction();
  const puId = fixedPu?._id || form.pollingUnit;

  useEffect(() => {
    if (open) setForm({ lga: '', ward: '', pollingUnit: '', category: '', title: '', description: '', priority: 'medium', assignedSupervisor: '' });
  }, [open]);

  useEffect(() => {
    if (!puId || !can('incidents:assign')) return setSupervisors([]);
    api.get('/incidents/supervisors', { pollingUnit: puId }).then((s) => setSupervisors(s)).catch(() => setSupervisors([]));
  }, [puId, can]);

  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value, ...(k === 'lga' ? { ward: '', pollingUnit: '' } : k === 'ward' ? { pollingUnit: '' } : {}) }));

  const save = async () => {
    const body = { pollingUnit: puId, category: form.category, title: form.title, description: form.description, priority: form.priority };
    if (form.assignedSupervisor) body.assignedSupervisor = form.assignedSupervisor;
    const inc = await run(() => api.post('/incidents', body), { success: 'Incident documented' });
    onSaved?.(inc);
    onClose();
  };

  const ROLE = { state_admin: 'State Admin', lga_coordinator: 'LGA Coordinator', ward_coordinator: 'Ward Coordinator' };

  return (
    <Modal
      open={open}
      onClose={onClose}
      size="lg"
      title="Document administrative incident"
      subtitle="Record what was observed. Incidents are logged as unconfirmed observations until reviewed."
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>Cancel</Button>
          <Button onClick={save} loading={pending} disabled={!puId || !form.category || form.title.trim().length < 5 || form.description.trim().length < 10}>
            Submit incident
          </Button>
        </>
      }
    >
      <div className="grid gap-4 sm:grid-cols-2">
        {fixedPu ? (
          <Field label="Polling unit" className="sm:col-span-2"><Input value={`${fixedPu.code} — ${fixedPu.name}`} disabled /></Field>
        ) : (
          <>
            <Field label="LGA" required><Select value={form.lga} onChange={set('lga')} placeholder="Select LGA" options={lgas} /></Field>
            <Field label="Ward" required><Select value={form.ward} onChange={set('ward')} placeholder="Select ward" options={wards} disabled={!form.lga} /></Field>
            <Field label="Polling unit" required className="sm:col-span-2"><Select value={form.pollingUnit} onChange={set('pollingUnit')} placeholder="Select polling unit" options={pus} disabled={!form.ward} /></Field>
          </>
        )}
        <Field label="Category" required>
          <Select value={form.category} onChange={set('category')} placeholder="Select category" options={Object.entries(INCIDENT_CATEGORY).map(([value, label]) => ({ value, label }))} />
        </Field>
        <Field label="Priority" required>
          <Select value={form.priority} onChange={set('priority')} options={Object.entries(PRIORITY).map(([value, v]) => ({ value, label: v.label }))} />
        </Field>
        <Field label="Short title" required className="sm:col-span-2" hint="Minimum 5 characters">
          <Input value={form.title} onChange={set('title')} maxLength={160} placeholder="e.g. Late arrival of polling officials" />
        </Field>
        <Field label="Description" required className="sm:col-span-2" hint="Describe what was observed, when, and by whom. Avoid conclusions or allegations.">
          <Textarea rows={4} value={form.description} onChange={set('description')} maxLength={5000} />
        </Field>
        {can('incidents:assign') && (
          <Field label="Assign supervisor (optional)" className="sm:col-span-2" hint={puId ? 'Only supervisors authorised for this polling unit are listed. They are notified immediately.' : 'Select a polling unit first'}>
            <Select value={form.assignedSupervisor} onChange={set('assignedSupervisor')} placeholder="Leave unassigned" disabled={!puId} options={supervisors.map((s) => ({ value: s._id, label: `${s.name} — ${ROLE[s.role]}` }))} />
          </Field>
        )}
      </div>
      <Notice tone="slate" className="mt-4">Documented incidents are administrative observations. They are not presented as established facts.</Notice>
    </Modal>
  );
}
