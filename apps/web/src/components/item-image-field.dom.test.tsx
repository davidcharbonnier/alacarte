// @vitest-environment jsdom
import '../test/dom';
import type { components } from '@alacarte/api-client';
import { createI18n } from '@alacarte/i18n';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { I18nextProvider } from 'react-i18next';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ItemForm } from '../pages/item-form';

// Same as pages/item-form.dom.test.tsx: openapi-fetch captures `fetch` when ./api loads.
const fetchMock = vi.hoisted(() => {
  const mock = vi.fn();
  globalThis.fetch = mock;
  return mock;
});
const toasts = vi.hoisted(() => ({ success: vi.fn(), warning: vi.fn() }));
vi.mock('../lib/toast', () => ({ notify: toasts }));
const prepared = new File(['jpeg'], 'image.jpg', { type: 'image/jpeg' });
const prepare = vi.hoisted(() => vi.fn());
vi.mock('../lib/item-image', async (original) => ({
  ...(await original<typeof import('../lib/item-image')>()),
  prepareImage: prepare,
}));

type Schema = components['schemas']['SchemaSummary'];
type Item = components['schemas']['ItemOut'];
const schema = {
  id: 1,
  name: 'wine',
  display_name: { fr: 'Wine', en: 'Wine' },
  groups: [],
  plural_name: { fr: 'Wines', en: 'Wines' },
  icon: 'wine',
  color: 'claret',
  is_active: true,
  unique_fields: [],
  fields: [
    {
      key: 'name',
      label: { fr: 'NAME', en: 'NAME' },
      field_type: 'text',
      required: true,
      order: 1,
      options: [],
      validation: [],
      display: {},
    },
  ],
} as Schema;

const onDone = vi.fn();
const setup = (item?: Partial<Item>) => {
  const user = userEvent.setup();
  render(
    <I18nextProvider i18n={createI18n('en')}>
      <QueryClientProvider client={new QueryClient()}>
        <ItemForm schema={schema} item={item as Item} onDone={onDone} />
      </QueryClientProvider>
    </I18nextProvider>,
  );
  return {
    user,
    input: screen.getByTestId('image-input') as HTMLInputElement,
    save: screen.getByRole('button', { name: item ? 'Save Changes' : 'Create' }),
  };
};
const calls = () =>
  fetchMock.mock.calls.map(
    ([r]) => `${(r as Request).method} ${new URL((r as Request).url).pathname}`,
  );

beforeEach(() => {
  vi.clearAllMocks();
  fetchMock.mockReset();
  prepare.mockResolvedValue(prepared);
  URL.createObjectURL = vi.fn(() => 'blob:preview');
  URL.revokeObjectURL = vi.fn();
});

describe('ItemImageField (FORM-08, IMG-01/02/04)', () => {
  it('takes images only, with no camera capture, and starts with the typed icon', () => {
    const { input } = setup();
    expect(input).toHaveAttribute('accept', 'image/*');
    expect(input).not.toHaveAttribute('capture');
    expect(screen.queryByRole('img', { name: 'Image' })).toBeNull();
    expect(screen.getByRole('button', { name: 'Add Image' })).toBeEnabled();
    expect(screen.queryByRole('button', { name: 'Remove Image' })).toBeNull();
  });
  it('shows the prepared file as the preview and offers change and remove', async () => {
    const { user, input } = setup();
    await user.upload(input, new File(['png'], 'big.png', { type: 'image/png' }));
    expect(await screen.findByRole('img', { name: 'Image' })).toHaveAttribute(
      'src',
      'blob:preview',
    );
    expect(screen.getByRole('button', { name: 'Change Image' })).toBeEnabled();
    expect(screen.getByRole('button', { name: 'Remove Image' })).toBeEnabled();
  });
  it('says so when the file cannot be used and keeps the form usable', async () => {
    prepare.mockRejectedValue(new Error('not an image'));
    const { user, input, save } = setup();
    await user.upload(input, new File(['x'], 'x.png', { type: 'image/png' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Could not use this image');
    expect(screen.queryByRole('img', { name: 'Image' })).toBeNull();
    expect(save).toBeEnabled();
  });
  it('disables Save while the file is being prepared', async () => {
    let done: (f: File) => void = () => {};
    prepare.mockReturnValue(new Promise<File>((r) => (done = r)));
    const { user, input, save } = setup();
    await user.upload(input, new File(['x'], 'x.png', { type: 'image/png' }));
    expect(save).toBeDisabled();
    done(prepared);
    await waitFor(() => expect(save).toBeEnabled());
  });
  it('removes the saved image only after a confirmation, and cancel keeps it', async () => {
    const { user } = setup({ id: 4, name: 'Chianti', image_url: 'https://img/old.jpg' });
    expect(screen.getByRole('img', { name: 'Image' })).toHaveAttribute(
      'src',
      'https://img/old.jpg',
    );
    await user.click(screen.getByRole('button', { name: 'Remove Image' }));
    const dialog = await screen.findByRole('alertdialog');
    expect(dialog).toHaveTextContent('Are you sure you want to remove this image?');
    await user.click(within(dialog).getByRole('button', { name: 'Cancel' }));
    expect(screen.getByRole('img', { name: 'Image' })).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Remove Image' }));
    await user.click(
      within(await screen.findByRole('alertdialog')).getByRole('button', { name: 'Remove' }),
    );
    expect(screen.queryByRole('img', { name: 'Image' })).toBeNull();
    expect(screen.getByRole('button', { name: 'Add Image' })).toBeEnabled();
    expect(fetchMock).not.toHaveBeenCalled(); // applied on save, not at once
  });
});

describe('ItemForm image on save (IMG-05/06/07, D-22)', () => {
  it('creates the item, then uploads under its id', async () => {
    fetchMock
      .mockResolvedValueOnce(Response.json({ id: 9 }))
      .mockResolvedValueOnce(Response.json({ image_url: 'u' }));
    const { user, input, save } = setup();
    await user.type(screen.getByLabelText(/^NAME/), 'Chianti');
    await user.upload(input, new File(['x'], 'x.png', { type: 'image/png' }));
    await user.click(save);
    await waitFor(() => expect(onDone).toHaveBeenCalledTimes(1));
    expect(calls()).toEqual(['POST /api/items/wine', 'POST /api/items/wine/9/image']);
    expect(toasts.success).toHaveBeenCalled();
    expect(toasts.warning).not.toHaveBeenCalled();
  });
  it('warns, keeps the item and closes the form when the upload fails', async () => {
    fetchMock
      .mockResolvedValueOnce(Response.json({ id: 9 }))
      .mockResolvedValueOnce(Response.json({ error: 'too big' }, { status: 400 }));
    const { user, input, save } = setup();
    await user.type(screen.getByLabelText(/^NAME/), 'Chianti');
    await user.upload(input, new File(['x'], 'x.png', { type: 'image/png' }));
    await user.click(save);
    await waitFor(() => expect(onDone).toHaveBeenCalledTimes(1));
    expect(toasts.warning).toHaveBeenCalledWith('Item saved, but image upload failed');
    expect(toasts.success).not.toHaveBeenCalled();
  });
  it('updates the item, then deletes the removed image', async () => {
    fetchMock
      .mockResolvedValueOnce(Response.json({ id: 4 }))
      .mockResolvedValueOnce(Response.json({ message: 'ok' }));
    const { user, save } = setup({ id: 4, name: 'Chianti', image_url: 'https://img/old.jpg' });
    await user.click(screen.getByRole('button', { name: 'Remove Image' }));
    await user.click(
      within(await screen.findByRole('alertdialog')).getByRole('button', { name: 'Remove' }),
    );
    await user.click(save);
    await waitFor(() => expect(onDone).toHaveBeenCalledTimes(1));
    expect(calls()).toEqual(['PUT /api/items/wine/4', 'DELETE /api/items/wine/4/image']);
  });
  it('sends no image request when the image was not touched', async () => {
    fetchMock.mockResolvedValueOnce(Response.json({ id: 4 }));
    const { user, save } = setup({ id: 4, name: 'Chianti', image_url: 'https://img/old.jpg' });
    await user.click(save);
    await waitFor(() => expect(onDone).toHaveBeenCalledTimes(1));
    expect(calls()).toEqual(['PUT /api/items/wine/4']);
  });
  it('keeps the picked image when the item save fails, and sends no image request', async () => {
    fetchMock.mockResolvedValue(Response.json({ error: 'bad' }, { status: 400 }));
    const { user, input, save } = setup();
    await user.type(screen.getByLabelText(/^NAME/), 'Chianti');
    await user.upload(input, new File(['x'], 'x.png', { type: 'image/png' }));
    await user.click(save);
    await waitFor(() => expect(screen.getByText('bad')).toBeInTheDocument());
    expect(screen.getByRole('img', { name: 'Image' })).toBeInTheDocument();
    expect(calls()).toEqual(['POST /api/items/wine']);
  });
});
