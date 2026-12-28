import { useEffect } from 'react';
import type { Meta, StoryObj } from '@storybook/nextjs-vite';
import { useForm } from 'react-hook-form';
import { Form, FormControl, FormDescription, FormField, FormItem, FormLabel, FormMessage } from './form';
import { Input } from './input';

const meta: Meta = { title: 'ui/Form' };
export default meta;

function Email({ error }: { error?: string }) {
  const form = useForm({ defaultValues: { email: 'camille' } });
  const { setError } = form;
  useEffect(() => {
    if (error) setError('email', { message: error });
  }, [error, setError]);

  return (
    <Form {...form}>
      <FormField
        control={form.control}
        name="email"
        render={({ field }) => (
          <FormItem className="max-w-[360px]">
            <FormLabel>E-mail</FormLabel>
            <FormControl>
              <Input type="email" {...field} />
            </FormControl>
            <FormDescription>Ton résumé du jour arrive à cette adresse.</FormDescription>
            <FormMessage />
          </FormItem>
        )}
      />
    </Form>
  );
}

export const Default: StoryObj = { render: () => <Email /> };
export const WithError: StoryObj = { render: () => <Email error="Cette adresse n'est pas valide." /> };
