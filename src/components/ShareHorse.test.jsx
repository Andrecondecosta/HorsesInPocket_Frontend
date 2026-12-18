import React from 'react';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import ShareHorse from './ShareHorse';
import { jsonResponse } from '../testUtils';

const HORSE = { id: 7, name: 'Bolt', images: ['http://img/bolt.jpg'] };

// Responde aos pedidos do modal conforme o URL e o método
const mockApi = ({ horseStatus = 200 } = {}) => {
  global.fetch = vi.fn((url, options = {}) => {
    if (url.endsWith('/share_via_link')) {
      return jsonResponse(201, { link: 'https://app/horses/shared/tok123' });
    }
    if (url.endsWith('/horses/7') && (options.method || 'GET') === 'GET') {
      return jsonResponse(horseStatus, HORSE);
    }
    return jsonResponse(200, {});
  });
};

const shareLinkCalls = () =>
  global.fetch.mock.calls.filter(([url]) => url.endsWith('/share_via_link'));

describe('ShareHorse', () => {
  beforeEach(() => {
    localStorage.setItem('authToken', 'jwt-de-teste');
  });

  test('abrir o modal não gera link (não gasta quota)', async () => {
    mockApi();
    render(<ShareHorse horseId={7} onClose={vi.fn()} />);

    expect(await screen.findByRole('button', { name: /generate link/i })).toBeInTheDocument();
    expect(shareLinkCalls()).toHaveLength(0);
    expect(screen.queryByRole('button', { name: /copy link/i })).not.toBeInTheDocument();
  });

  test('o link só é gerado ao clicar em "Generate Link", uma única vez', async () => {
    mockApi();
    render(<ShareHorse horseId={7} onClose={vi.fn()} />);

    userEvent.click(await screen.findByRole('button', { name: /generate link/i }));

    expect(await screen.findByRole('button', { name: /copy link/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /whatsapp/i })).toBeInTheDocument();
    expect(shareLinkCalls()).toHaveLength(1);
  });

  test('o link enviado pelo WhatsApp não leva a imagem nem o nome do cavalo', async () => {
    mockApi();
    window.open = vi.fn();
    render(<ShareHorse horseId={7} onClose={vi.fn()} />);

    userEvent.click(await screen.findByRole('button', { name: /generate link/i }));
    userEvent.click(await screen.findByRole('button', { name: /whatsapp/i }));

    const sentUrl = decodeURIComponent(window.open.mock.calls[0][0]);
    expect(sentUrl).toContain('https://app/horses/shared/tok123');
    expect(sentUrl).not.toContain('horseImage');
    expect(sentUrl).not.toContain('horseName');
    expect(sentUrl).not.toContain('http://img/bolt.jpg');
  });

  test('sem partilha por email (nunca funcionou); erros do link aparecem na janela e Cancel fecha', async () => {
    global.fetch = vi.fn((url) =>
      url.endsWith('/share_via_link') ? jsonResponse(403, { error: 'Not allowed' }) : jsonResponse(200, HORSE)
    );
    const onClose = vi.fn();
    render(<ShareHorse horseId={7} onClose={onClose} />);

    userEvent.click(await screen.findByRole('button', { name: /generate link/i }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Error generating share link.');
    expect(screen.queryByPlaceholderText('Enter email')).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: /generate link/i })).toBeInTheDocument();

    userEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  test('falha ao carregar o cavalo mostra o erro e um botão Close', async () => {
    mockApi({ horseStatus: 500 });
    const onClose = vi.fn();
    render(<ShareHorse horseId={7} onClose={onClose} />);

    expect(await screen.findByText('Error loading horse data.')).toBeInTheDocument();
    userEvent.click(screen.getByRole('button', { name: 'Close' }));

    await waitFor(() => expect(onClose).toHaveBeenCalledTimes(1));
  });

  test('a permissão para voltar a partilhar vai no pedido e fica bloqueada depois de gerado o link', async () => {
    mockApi();
    render(<ShareHorse horseId={7} onClose={vi.fn()} />);

    const allow = await screen.findByRole('checkbox', { name: /allow them to share this horse/i });
    expect(allow).not.toBeChecked();
    userEvent.click(allow);
    userEvent.click(screen.getByRole('button', { name: /generate link/i }));

    await screen.findByRole('button', { name: /copy link/i });
    expect(JSON.parse(shareLinkCalls()[0][1].body)).toEqual({ expires_at: null, can_reshare: true });
    expect(allow).toBeDisabled();
  });
});
