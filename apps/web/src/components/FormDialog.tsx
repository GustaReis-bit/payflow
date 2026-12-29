import { useEffect, useId, useRef, type ReactNode } from 'react';
import type { useSubmit } from '../use-submit';
import { Button } from './Button';

interface FormDialogProps {
  title: string;
  submitLabel: string;
  form: ReturnType<typeof useSubmit>;
  onClose: () => void;
  children: ReactNode;
}

/** Janela nativa: o navegador cuida do foco, da tecla Esc e do fundo inativo. */
export function FormDialog({ title, submitLabel, form, onClose, children }: FormDialogProps) {
  const dialog = useRef<HTMLDialogElement>(null);
  const titleId = useId();

  useEffect(() => {
    const element = dialog.current;
    // A janela sai do DOM ao fechar, e aí o navegador não devolve o foco: devolvemos aqui.
    const opener = document.activeElement as HTMLElement | null;
    element?.showModal();
    return () => {
      element?.close();
      if (opener?.isConnected) opener.focus();
    };
  }, []);

  useEffect(() => {
    dialog.current?.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus();
  }, [form.error]);

  return (
    <dialog
      ref={dialog}
      aria-labelledby={titleId}
      // Esc avisa a tela, que remove a janela; sem isso ela fecharia e o estado ficaria para trás.
      onCancel={(event) => {
        event.preventDefault();
        onClose();
      }}
      className="bg-surface border-line text-ink backdrop:bg-canvas/80 animate-dialog m-auto w-[calc(100%-2.5rem)] max-w-lg rounded-lg border p-6 sm:p-8"
    >
      <form
        noValidate
        onSubmit={(event) => {
          event.preventDefault();
          void form.submit();
        }}
      >
        <h2 id={titleId} className="text-2xl font-bold tracking-tight">
          {title}
        </h2>
        <div className="mt-5 space-y-5">{children}</div>
        {form.message && (
          <p role="alert" className="text-down mt-5">
            {form.message}
          </p>
        )}
        <div className="mt-7 flex flex-wrap justify-end gap-3">
          <Button variant="quiet" onClick={onClose} className="px-5">
            Voltar
          </Button>
          <Button type="submit" aria-disabled={form.sending}>
            {form.sending ? 'Salvando' : submitLabel}
          </Button>
        </div>
      </form>
    </dialog>
  );
}
