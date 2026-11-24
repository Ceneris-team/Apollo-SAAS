import { toast as sonnerToast } from 'sonner';

interface NotificationError {
  message?: string;
  response?: { data?: { message?: string | string[] } };
}

export const notify = {
  success: (message: string, description?: string) => {
    sonnerToast.success(message, { description });
  },

  error: (message: string, error?: NotificationError) => {
    // Si viene un error DTO del backend NestJS, extrae el mensaje de forma automática
    const apiMessage = error?.response?.data?.message;
    const finalDescription = Array.isArray(apiMessage)
      ? apiMessage.join(', ')
      : apiMessage || error?.message;

    sonnerToast.error(message, {
      description: finalDescription,
    });
  },

  info: (message: string, description?: string) => {
    sonnerToast.info(message, { description });
  },

  // Notificación asíncrona optimizada para subidas a S3 o trabajos pesados
  promise: <T>(
    promise: Promise<T>,
    messages: {
      loading: string;
      success: string | ((data: T) => string);
      error: string | ((err: unknown) => string);
    }
  ) => {
    return sonnerToast.promise(promise, messages);
  },
};
