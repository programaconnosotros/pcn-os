import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { toast } from 'sonner';
import { announceEvent, setEventDraft } from '@/actions/events/event-publishing';
import { EventPublishing } from './event-publishing';

jest.mock('@/actions/events/event-publishing', () => ({
  setEventDraft: jest.fn(),
  announceEvent: jest.fn(),
}));
jest.mock('sonner', () => ({ toast: { success: jest.fn(), error: jest.fn() } }));
const replace = jest.fn();
const refresh = jest.fn();
jest.mock('next/navigation', () => ({
  useRouter: () => ({ replace, refresh }),
  usePathname: () => '/eventos/e1',
}));

// User-event flows through Radix portals: give them room on a busy machine
jest.setTimeout(20_000);

const props = {
  eventId: 'e1',
  eventName: 'Meetup PCN',
  isDraft: true,
  announcedAt: null,
  isUpcoming: true,
};

describe('EventPublishing', () => {
  it('publishes a draft and then recommends announcing it, which the user decides', async () => {
    jest.mocked(setEventDraft).mockResolvedValue({ canAnnounce: true } as never);
    jest.mocked(announceEvent).mockResolvedValue({} as never);
    render(<EventPublishing {...props} />);
    expect(screen.getByText('borrador')).toBeInTheDocument();

    await userEvent.click(screen.getByRole('button', { name: /publicar\(\);/ }));

    expect(setEventDraft).toHaveBeenCalledWith('e1', false);
    const dialog = await screen.findByRole('alertdialog');
    expect(dialog).toHaveTextContent('¿Anunciar el evento a la comunidad?');
    expect(announceEvent).not.toHaveBeenCalled();

    // The dialog opens while publishing is still pending, with its buttons disabled.
    const send = screen.getByRole('button', { name: /enviar anuncio/ });
    await waitFor(() => expect(send).toBeEnabled());
    await userEvent.click(send);
    await waitFor(() => expect(announceEvent).toHaveBeenCalledWith('e1'));
    expect(toast.success).toHaveBeenCalledWith('Anuncio enviado a la comunidad');
  });

  it('lets the user skip the announcement', async () => {
    jest.mocked(setEventDraft).mockResolvedValue({ canAnnounce: true } as never);
    render(<EventPublishing {...props} />);

    await userEvent.click(screen.getByRole('button', { name: /publicar\(\);/ }));
    const skip = await screen.findByRole('button', { name: 'ahora no' });
    await waitFor(() => expect(skip).toBeEnabled());
    await userEvent.click(skip);

    await waitFor(() => expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument());
    expect(announceEvent).not.toHaveBeenCalled();
  });

  it("doesn't ask when the event can't be announced", async () => {
    jest.mocked(setEventDraft).mockResolvedValue({ canAnnounce: false } as never);
    render(<EventPublishing {...props} />);

    await userEvent.click(screen.getByRole('button', { name: /publicar\(\);/ }));

    await waitFor(() => expect(toast.success).toHaveBeenCalledWith('Evento publicado'));
    expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument();
  });

  it('takes a published event back to draft', async () => {
    jest.mocked(setEventDraft).mockResolvedValue({ canAnnounce: false } as never);
    render(<EventPublishing {...props} isDraft={false} announcedAt={new Date('2026-12-01')} />);
    expect(screen.queryByRole('button', { name: /enviarAnuncio/ })).not.toBeInTheDocument();

    await userEvent.click(screen.getByRole('button', { name: /volverABorrador/ }));

    expect(setEventDraft).toHaveBeenCalledWith('e1', true);
  });

  it('opens the offer right away for a newly created event, once', async () => {
    render(<EventPublishing {...props} isDraft={false} offerAnnouncement />);

    expect(await screen.findByRole('alertdialog')).toBeInTheDocument();
    expect(replace).toHaveBeenCalledWith('/eventos/e1', { scroll: false });
    // The announcement can still go out later from the bar.
    expect(screen.getByText(/todavía no se anunció/)).toBeInTheDocument();
  });

  it('says so when the announcement fails (production hides the thrown message)', async () => {
    jest.mocked(announceEvent).mockRejectedValue(new Error('Este evento ya se anunció'));
    render(<EventPublishing {...props} isDraft={false} />);

    await userEvent.click(screen.getByRole('button', { name: /enviarAnuncio/ }));
    await userEvent.click(await screen.findByRole('button', { name: /enviar anuncio/ }));

    await waitFor(() => expect(toast.error).toHaveBeenCalledWith('No se pudo enviar el anuncio'));
  });
});
