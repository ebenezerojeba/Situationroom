import { Printer } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { useAction } from '../hooks/useApi';
import { api } from '../services/api';
import { Button } from './ui';

/**
 * Downloads the printable Polling Units Monitor's Report Sheets (one page per polling unit,
 * pre-filled with LGA, ward and polling unit). Pass `ward` or `lga`, or `blank` for one empty sheet.
 */
export default function PrintSheetsButton({ ward, lga, blank, label = 'Print report sheets', size = 'md', variant = 'secondary', className }) {
  const { eventId } = useApp();
  const { run, pending } = useAction();
  const params = { event: eventId, ward, lga, blank: blank ? '1' : undefined };
  return (
    <Button
      size={size}
      variant={variant}
      icon={Printer}
      loading={pending}
      className={className}
      onClick={(e) => {
        e.stopPropagation();
        run(() => api.download('/print/report-sheets', params, 'monitor-report-sheets.pdf'), { success: 'Report sheets ready to print' });
      }}
    >
      {label}
    </Button>
  );
}
