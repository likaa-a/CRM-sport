import { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { toast } from 'sonner';
import { api } from './api';
import type { Row } from './config';

// Nested tables leave the parent card's URL intact.
export function useRecord(resource: string, embedded = false) {
  const [params, setParams] = useSearchParams();
  const id = embedded ? null : params.get('record');
  const [row, setRow] = useState<Row | null>(null);
  useEffect(() => {
    if (embedded) return;
    if (!id) {
      setRow(null);
      return;
    }
    if (row?.id === id) return;
    let active = true;
    api('/' + resource + '/' + encodeURIComponent(id))
      .then((record) => {
        if (active) setRow(record);
      })
      .catch((error) => {
        if (active) {
          toast.error(error.message);
          open(null);
        }
      });
    return () => {
      active = false;
    };
  }, [id, resource, embedded]);
  function open(next: Row | null) {
    setRow(next);
    if (embedded || (!next && !id)) return;
    const query = new URLSearchParams(params);
    if (next) query.set('record', next.id);
    else query.delete('record');
    setParams(query, { replace: !!id });
  }
  return [row, open] as const;
}
