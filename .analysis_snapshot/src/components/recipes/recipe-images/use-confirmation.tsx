'use client';

import { useCallback, useState } from 'react';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '~/components/ui/alert-dialog';

interface ConfirmationOptions {
  title?: string;
  description?: string;
  confirmText?: string;
  cancelText?: string;
  variant?: 'default' | 'destructive';
}

export function useConfirmation() {
  const [isOpen, setIsOpen] = useState(false);
  const [options, setOptions] = useState<ConfirmationOptions>({});
  const [onConfirm, setOnConfirm] = useState<(() => void) | null>(null);

  const confirm = useCallback(
    (
      message: string,
      onConfirmCallback: () => void,
      confirmationOptions?: ConfirmationOptions,
    ) => {
      setOptions({
        title: confirmationOptions?.title || 'Are you sure?',
        description: message,
        confirmText: confirmationOptions?.confirmText || 'Confirm',
        cancelText: confirmationOptions?.cancelText || 'Cancel',
        variant: confirmationOptions?.variant || 'default',
      });
      setOnConfirm(() => onConfirmCallback);
      setIsOpen(true);
    },
    [],
  );

  const handleConfirm = useCallback(() => {
    onConfirm?.();
    setIsOpen(false);
    setOnConfirm(null);
  }, [onConfirm]);

  const handleCancel = useCallback(() => {
    setIsOpen(false);
    setOnConfirm(null);
  }, []);

  const ConfirmationDialog = () => (
    <AlertDialog open={isOpen} onOpenChange={setIsOpen}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>{options.title}</AlertDialogTitle>
          <AlertDialogDescription>{options.description}</AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel onClick={handleCancel}>
            {options.cancelText}
          </AlertDialogCancel>
          <AlertDialogAction
            onClick={handleConfirm}
            className={
              options.variant === 'destructive'
                ? 'bg-destructive text-destructive-foreground hover:bg-destructive/90'
                : ''
            }
          >
            {options.confirmText}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );

  return { confirm, ConfirmationDialog };
}
