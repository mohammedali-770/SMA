// @vitest-environment jsdom
/**
 * The shared delivery map. Google is replaced by a stub that hands the test the
 * canvas props, so a "tap" here is exactly what the real map reports. What is
 * under test is everything that decides which branches are written, and with
 * what: a saved area is live the moment the call returns, and clearing one
 * makes place_order refuse every delivery order for that branch.
 */
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import React from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import type { Branch, DeliveryZone } from '../../types';
import type { DeliveryMapCanvasProps } from './view/branches/DeliveryMapCanvas';

const canvas = vi.hoisted(() => ({ props: null as unknown }));
vi.mock('./view/branches/DeliveryMapCanvas', () => ({
  DeliveryMapCanvas: (props: unknown) => {
    canvas.props = props;
    return null;
  },
}));
vi.mock('../../context/AppContext', () => ({ AppContext: React.createContext(undefined) }));
const config = vi.hoisted(() => ({
  provider: 'google',
  isConfigured: true,
  googleKey: 'k',
  defaultCenter: { lng: 46, lat: 24 },
  defaultZoom: 11,
}));
vi.mock('../../lib/map', () => ({ mapConfig: config }));

import { DeliveryMapEditor } from './DeliveryMapEditor';

const branch = (id: string, longitude: number, over: Partial<Branch> = {}): Branch => ({
  id,
  nameEn: `Branch ${id}`,
  nameAr: `فرع ${id}`,
  addressAr: '',
  addressEn: '',
  phone: '',
  latitude: 26.5,
  longitude,
  isActive: true,
  deliveryEnabled: true,
  deliveryFee: 0,
  minDeliveryOrder: 0,
  ...over,
});
const ring = (x: number, y = 26.5, s = 0.02) => [
  [x, y],
  [x + s, y],
  [x + s, y + s],
  [x, y + s],
  [x, y],
];
const zone = (branchId: string, x: number): DeliveryZone => ({
  id: `z-${branchId}`,
  branchId,
  name: `Zone ${branchId}`,
  isActive: true,
  geojson: { type: 'MultiPolygon', coordinates: [[ring(x)]] },
});

const map = () => canvas.props as DeliveryMapCanvasProps;
const tap = (lng: number, lat: number) => act(() => map().onTap({ lng, lat }));
const click = (name: string | RegExp) => fireEvent.click(screen.getByRole('button', { name }));

const onSave = vi.fn();
const onClear = vi.fn();
const onClose = vi.fn();
let confirm: ReturnType<typeof vi.spyOn>;

function open(over: Partial<React.ComponentProps<typeof DeliveryMapEditor>> = {}) {
  render(
    <DeliveryMapEditor
      branches={[branch('A', 50), branch('B', 50.1), branch('Off', 50.2, { deliveryEnabled: false })]}
      zones={[zone('A', 50), zone('B', 50.1)]}
      focusBranchId={null}
      disabled={false}
      isRTL={false}
      onClose={onClose}
      onSave={onSave}
      onClear={onClear}
      {...over}
    />,
  );
}
const drawSquare = (x: number, y: number, s = 0.02) => {
  click('Draw an area');
  tap(x, y);
  tap(x + s, y);
  tap(x + s, y + s);
  tap(x, y + s);
  act(() => map().onCloseDraft());
};

beforeEach(() => {
  onSave.mockReset().mockResolvedValue(undefined);
  onClear.mockReset().mockResolvedValue(undefined);
  onClose.mockReset();
  config.provider = 'google';
  config.isConfigured = true;
  confirm = vi.spyOn(window, 'confirm').mockReturnValue(true);
});
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

describe('drawing and giving an area to a branch', () => {
  it('offers the nearest delivering branch first and saves only that branch, old area kept', async () => {
    open();
    expect((screen.getByRole('button', { name: 'Save' }) as HTMLButtonElement).disabled).toBe(true);
    drawSquare(50.02, 26.6);
    expect((screen.getByRole('radio', { name: /Branch A/ }) as HTMLInputElement).checked).toBe(true);
    fireEvent.click(screen.getByRole('radio', { name: /Branch B/ }));
    click('Give the area to this branch');
    click('Save (1)');

    await waitFor(() => expect(onSave).toHaveBeenCalledTimes(1));
    const [id, geojson, name] = onSave.mock.calls[0];
    expect([id, name]).toEqual(['B', 'Zone B']);
    expect(geojson.type).toBe('MultiPolygon');
    expect(geojson.coordinates).toHaveLength(2);
    expect(geojson.coordinates[0]).toEqual([ring(50.1)]);
    expect(confirm.mock.calls[0][0]).toContain('Branch B');
    expect(confirm.mock.calls[0][0]).not.toContain('Branch A');
    await screen.findByText('Saved. The new areas are live.');
  });

  it('starts on the branch whose card opened the map', () => {
    open({ focusBranchId: 'B' });
    drawSquare(49.9, 26.5);
    expect((screen.getByRole('radio', { name: /Branch B/ }) as HTMLInputElement).checked).toBe(true);
  });

  it('refuses a line that cuts another, ignores a double tap, and deletes the last pin', () => {
    open();
    click('Draw an area');
    tap(50, 26);
    tap(50.02, 26);
    tap(50.02, 26);
    tap(50.02, 26.02);
    tap(50.01, 26.02);
    expect(map().draft).toHaveLength(4);
    tap(50.01, 25.99);
    expect(map().draft).toHaveLength(4);
    screen.getByText('That line cuts another line. Choose another place.');
    fireEvent.keyDown(document.body, { key: 'Backspace' });
    expect(map().draft).toHaveLength(3);
    fireEvent.keyDown(document.body, { key: 'Escape' });
    expect(map().draft).toBeNull();
    expect(onClose).not.toHaveBeenCalled();
  });

  it('joins a new area to the same branch’s area when they overlap', async () => {
    open();
    drawSquare(50.01, 26.51);
    click('Give the area to this branch');
    click('Save (1)');
    await waitFor(() => expect(onSave).toHaveBeenCalled());
    expect(onSave.mock.calls[0][1].type).toBe('Polygon');
  });
});

describe('changing an area', () => {
  it('moving it to another branch writes both, clearing the one left empty and naming it', async () => {
    open();
    tap(50.01, 26.51);
    fireEvent.change(screen.getByLabelText('Branch'), { target: { value: 'B' } });
    click('Save (2)');
    await waitFor(() => expect(onClear).toHaveBeenCalledWith('A'));
    expect(onSave).toHaveBeenCalledTimes(1);
    expect(onSave.mock.calls[0][0]).toBe('B');
    expect(confirm.mock.calls[0][0]).toMatch(/Left with no area: “Branch A”/);
  });

  it('refuses a border that cuts itself, accepts a good one, and undoes it', () => {
    open();
    const area = map().areas.find((a) => a.branchId === 'A')!;
    const bad = [[area.rings[0][0], area.rings[0][2], area.rings[0][1], area.rings[0][3]]];
    let accepted = true;
    act(() => {
      accepted = map().onReshape(area.id, bad);
    });
    expect(accepted).toBe(false);
    const good = [[[49.99, 26.49] as [number, number], ...area.rings[0].slice(1)]];
    act(() => {
      accepted = map().onReshape(area.id, good);
    });
    expect(accepted).toBe(true);
    screen.getByRole('button', { name: 'Save (1)' });
    click('Undo');
    expect((screen.getByRole('button', { name: 'Save' }) as HTMLButtonElement).disabled).toBe(true);
  });

  it('writes nothing when the confirmation is declined', () => {
    confirm.mockReturnValue(false);
    open();
    tap(50.01, 26.51);
    click('Delete the area');
    click('Save (1)');
    expect(onClear).not.toHaveBeenCalled();
    expect(onSave).not.toHaveBeenCalled();
    screen.getByRole('button', { name: 'Save (1)' });
  });

  it('names a branch that failed, keeps it unsaved, and does not send the others again', async () => {
    onSave.mockRejectedValueOnce(new Error('Invalid zone GeoJSON'));
    open();
    for (const id of ['A', 'B']) {
      const area = map().areas.find((a) => a.branchId === id)!;
      act(() => {
        map().onReshape(area.id, [[...area.rings[0].slice(0, 3), [area.rings[0][3][0], 26.53]]]);
      });
    }
    click('Save (2)');
    await screen.findByText(/Branch A: Invalid zone GeoJSON/);
    expect(onSave.mock.calls.map((c) => c[0])).toEqual(['A', 'B']);
    click('Save (1)');
    await screen.findByText('Saved. The new areas are live.');
    expect(onSave.mock.calls.map((c) => c[0])).toEqual(['A', 'B', 'A']);
  });
});

describe('looking', () => {
  it('says which branch gets a customer, and that an uncovered place has none', () => {
    open({
      branches: [branch('A', 50, { isActive: false }), branch('B', 50.1)],
      zones: [zone('A', 50), zone('B', 50)],
    });
    click('Try a customer');
    tap(50.01, 26.51);
    screen.getByText('The order goes to Branch B');
    screen.getByText('Closed now');
    tap(40, 20);
    screen.getByText('No delivery at this location');
  });

  it('is view-only for an accountant', () => {
    open({ disabled: true });
    expect(screen.queryByRole('button', { name: /Draw an area|Save|Undo/ })).toBeNull();
    tap(50.01, 26.51);
    screen.getByText('Branch A area');
    expect(screen.queryByRole('button', { name: 'Delete the area' })).toBeNull();
    expect(map().editable).toBe(false);
    const area = map().areas[0];
    let accepted = true;
    act(() => {
      accepted = map().onReshape(area.id, area.rings);
    });
    expect(accepted).toBe(false);
  });

  it('asks before leaving with unsaved changes, and not otherwise', () => {
    confirm.mockReturnValue(false);
    open();
    click('Close');
    expect(onClose).toHaveBeenCalledTimes(1);
    tap(50.01, 26.51);
    click('Delete the area');
    click('Close');
    expect(confirm).toHaveBeenCalledTimes(1);
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('says the map needs Google when it is not set up', () => {
    config.isConfigured = false;
    open();
    screen.getByText('Map setup required');
    expect(screen.queryByRole('button', { name: 'Save' })).toBeNull();
  });
});
