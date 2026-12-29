import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { LanguageProvider } from '@/components/design-system';
import type { RepairPhoto } from '@/services/repair.service';
import { PhotoCard } from './PhotoCard';
import { dragState, STAGE_MIME } from './helpers';

const photo: RepairPhoto = {
  id: 'p1', repairId: 'r1', repairStageId: 's1', stageCode: 'S01', storagePath: 'a/b.jpg',
  thumbnailPath: null, filename: 'b.jpg', captureOrder: 1, capturedAt: null, repairSelected: false,
  reportOrder: null, url: 'http://x/b.jpg', thumbnailUrl: 'http://x/b-thumb.jpg', uploadedBy: 'Ana',
};

function setup(over: Partial<React.ComponentProps<typeof PhotoCard>> = {}) {
  const props = {
    photo, originStageId: 's1', dimmed: false, action: 'add' as const, actionLabel: 'Seleccionar',
    onDragStart: vi.fn(), onDragEnd: vi.fn(), onAction: vi.fn(), onPreview: vi.fn(), ...over,
  };
  render(<LanguageProvider><PhotoCard {...props} /></LanguageProvider>);
  return props;
}

describe('repair PhotoCard', () => {
  it('shows the uploader and fires the action without opening the preview', () => {
    const p = setup();
    expect(screen.getByText(/Ana/)).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Seleccionar' }));
    expect(p.onAction).toHaveBeenCalledTimes(1);
    expect(p.onPreview).not.toHaveBeenCalled();
  });

  it('opens the preview when the thumbnail is clicked', () => {
    const p = setup();
    fireEvent.click(screen.getByAltText('b.jpg'));
    expect(p.onPreview).toHaveBeenCalledTimes(1);
  });

  it('hides the action button in read-only mode (client)', () => {
    setup({ readOnly: true });
    expect(screen.queryByRole('button')).toBeNull();
  });

  it('disables the action while pending', () => {
    const p = setup({ pending: true });
    const btn = screen.getByRole('button', { name: 'Seleccionar' }) as HTMLButtonElement;
    expect(btn.disabled).toBe(true);
    fireEvent.click(btn);
    expect(p.onAction).not.toHaveBeenCalled();
  });

  it('records the origin stage in dragState on dragstart and clears it on dragend', () => {
    const p = setup();
    const card = screen.getByTitle('b.jpg');
    const data: Record<string, string> = {};
    const dataTransfer = { setData: (k: string, v: string) => { data[k] = v; }, effectAllowed: '' };
    fireEvent.dragStart(card, { dataTransfer });
    expect(dragState.originStageId).toBe('s1');
    expect(data['text/plain']).toBe('p1');
    expect(data[STAGE_MIME]).toBe('s1');
    expect(p.onDragStart).toHaveBeenCalled();
    fireEvent.dragEnd(card);
    expect(dragState.originStageId).toBeNull();
  });
});
