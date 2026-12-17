import { useEffect, useState } from 'react';
import { useBlocker } from 'react-router-dom';
import * as Dialog from '@radix-ui/react-dialog';

const dirty = () => Boolean(document.querySelector('[data-unsaved="true"]'));
const eventName = 'sektsiya:discard';
export function guard(action: () => void) {
  if (!dirty()) return action();
  window.dispatchEvent(new CustomEvent(eventName, { detail: action }));
}

export function Drafts() {
  const [pending, setPending] = useState<(() => void) | null>(null);
  const blocker = useBlocker(dirty);
  useEffect(() => {
    const ask = (event: Event) => setPending(() => (event as CustomEvent).detail);
    const before = (event: BeforeUnloadEvent) => {
      if (dirty()) {
        event.preventDefault();
        event.returnValue = true;
      }
    };
    window.addEventListener(eventName, ask);
    window.addEventListener('beforeunload', before);
    return () => {
      window.removeEventListener(eventName, ask);
      window.removeEventListener('beforeunload', before);
    };
  }, []);
  function finish(discard: boolean) {
    setPending(null);
    if (blocker.state === 'blocked') {
      if (discard) blocker.proceed();
      else blocker.reset();
    } else if (discard) pending?.();
  }
  return (
    <Dialog.Root
      open={!!pending || blocker.state === 'blocked'}
      onOpenChange={(open) => !open && finish(false)}
    >
      <Dialog.Portal>
        <Dialog.Overlay className="dialog-overlay discard-overlay" />
        <Dialog.Content className="dialog-content compact-dialog discard-dialog">
          <Dialog.Title>Выйти без сохранения?</Dialog.Title>
          <Dialog.Description>Введённые данные будут потеряны.</Dialog.Description>
          <div className="form-actions">
            <button className="button secondary" onClick={() => finish(false)}>
              Продолжить работу
            </button>
            <button className="button primary" onClick={() => finish(true)}>
              Выйти без сохранения
            </button>
          </div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
