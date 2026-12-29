/**
 * The Google map under the shared delivery map: it paints what it is given and
 * reports taps and moved pins. Every decision (what a tap means, whether a new
 * border is allowed) belongs to `DeliveryMapEditor`.
 *
 * Google objects are kept in refs and synchronised by effects, one per layer,
 * so moving a pin does not rebuild the map or lose the operator's zoom.
 */
import React, { useEffect, useRef, useState } from 'react';

import { STREET_CELL, streetCells, toPin, type DeliveryArea } from '../../../../lib/deliveryMap';
import type { GeoPoint } from '../../../../lib/geo';
import { loadGoogleMaps, type LngLat } from '../../../../lib/googleMaps';
import { mapConfig } from '../../../../lib/map';

export interface MapBranch {
  id: string;
  name: string;
  color: string;
  lat: number;
  lng: number;
  delivers: boolean;
  open: boolean;
}

export interface MapFocus {
  points: GeoPoint[];
  zoom?: number;
}

export interface DeliveryMapCanvasProps {
  isRTL: boolean;
  branches: MapBranch[];
  areas: DeliveryArea[];
  selectedId: string | null;
  /** The selected area's pins can be moved. */
  editable: boolean;
  selectedPin: LngLat | null;
  /** Pins of the area being drawn; null when not drawing. */
  draft: LngLat[] | null;
  /** A tap asks a question (a customer's address) rather than picking an area. */
  asking: boolean;
  customer: { point: GeoPoint; branch: GeoPoint | null } | null;
  /** Areas to cut out of the red layer; null hides the layer. */
  coveredBy: DeliveryArea[] | null;
  focus: MapFocus;
  onTap: (point: GeoPoint) => void;
  onCloseDraft: () => void;
  /** Returns false to refuse the new border; the map then puts the old one back. */
  onReshape: (areaId: string, rings: LngLat[][]) => boolean;
  onPinTap: (areaId: string, ring: number, pin: number) => void;
  onError: (message: string) => void;
}

// Literals because the SDK paints to its own canvas and cannot read a token.
const INK = '#241436';
const RED = '#E02D3D';
const WHITE = '#FFFFFF';

const at = ([lng, lat]: LngLat) => ({ lng, lat });
const PIN_PATH = 'M0 0C-7 -9 -10 -13 -10 -19A10 10 0 1 1 10 -19C10 -13 7 -9 0 0Z';
/** Below this zoom sixteen branch names would sit on top of each other. */
const NAMES_FROM_ZOOM = 12;

/** Mercator y, so latitudes land exactly where the tiles put them. */
const mercatorY = (lat: number): number => {
  const s = Math.sin((lat * Math.PI) / 180);
  return 0.5 - Math.log((1 + s) / (1 - s)) / (4 * Math.PI);
};

/**
 * Inhabited streets nobody covers, hatched red. A canvas rather than polygons,
 * because "streets minus every area" is one compositing step here and a heavy
 * geometry subtraction on every moved pin anywhere else.
 */
function createUncoveredLayer(map: google.maps.Map) {
  const g = window.google!.maps;
  const canvas = document.createElement('canvas');
  canvas.style.position = 'absolute';
  canvas.style.pointerEvents = 'none';
  let areas: DeliveryArea[] | null = null;
  let hatch: CanvasPattern | null = null;

  const paint = (projection: google.maps.MapCanvasProjection | null) => {
    const ctx = canvas.getContext('2d');
    const center = map.getCenter();
    const mid = center && projection?.fromLatLngToDivPixel(center);
    if (!ctx || !mid || !projection) return;
    if (!areas) {
      canvas.style.display = 'none';
      return;
    }
    canvas.style.display = '';

    // Twice the visible size, so a pan does not run off the edge before `idle`.
    const { offsetWidth: w, offsetHeight: h } = map.getDiv();
    const left = Math.round(mid.x - w);
    const top = Math.round(mid.y - h);
    if (canvas.width !== w * 2 || canvas.height !== h * 2) {
      canvas.width = w * 2;
      canvas.height = h * 2;
      hatch = null;
    }
    canvas.style.left = `${left}px`;
    canvas.style.top = `${top}px`;

    // The projection is linear in lng and in mercator y: two points give it all.
    const c = center.toJSON();
    const other = projection.fromLatLngToDivPixel(new g.LatLng(c.lat + 0.1, c.lng + 0.1));
    if (!other) return;
    const kx = (other.x - mid.x) / 0.1;
    const ky = (other.y - mid.y) / (mercatorY(c.lat + 0.1) - mercatorY(c.lat));
    const x = (lng: number) => mid.x - left + (lng - c.lng) * kx;
    const y = (lat: number) => mid.y - top + (mercatorY(lat) - mercatorY(c.lat)) * ky;

    ctx.globalCompositeOperation = 'source-over';
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.fillStyle = INK;
    const half = STREET_CELL / 2;
    for (const cell of streetCells) {
      const x0 = Math.floor(x(cell.lng - half));
      const y0 = Math.floor(y(cell.lat + half));
      ctx.fillRect(x0, y0, Math.ceil(x(cell.lng + half)) - x0, Math.ceil(y(cell.lat - half)) - y0);
    }
    ctx.globalCompositeOperation = 'destination-out';
    for (const area of areas) {
      ctx.beginPath();
      for (const ring of area.rings) {
        ring.forEach(([lng, lat], i) => (i ? ctx.lineTo(x(lng), y(lat)) : ctx.moveTo(x(lng), y(lat))));
        ctx.closePath();
      }
      ctx.fill('evenodd');
    }
    ctx.globalCompositeOperation = 'source-in';
    if (!hatch) {
      const tile = document.createElement('canvas');
      tile.width = tile.height = 9;
      const t = tile.getContext('2d')!;
      t.globalAlpha = 0.14;
      t.fillStyle = RED;
      t.fillRect(0, 0, 9, 9);
      t.globalAlpha = 0.6;
      t.strokeStyle = RED;
      t.lineWidth = 1.6;
      t.beginPath();
      for (const o of [-9, 0, 9]) {
        t.moveTo(o - 1, 10);
        t.lineTo(o + 10, -1);
      }
      t.stroke();
      hatch = ctx.createPattern(tile, 'repeat');
    }
    ctx.fillStyle = hatch ?? RED;
    ctx.fillRect(0, 0, canvas.width, canvas.height);
  };

  const overlay = new g.OverlayView();
  // The lowest pane: above the tiles, below every area, so an area stays readable.
  overlay.onAdd = () => {
    overlay.getPanes()?.mapPane.appendChild(canvas);
  };
  overlay.onRemove = () => canvas.remove();
  overlay.draw = () => paint(overlay.getProjection() ?? null);
  overlay.setMap(map);
  const idle = map.addListener('idle', () => overlay.draw());
  return {
    show(next: DeliveryArea[] | null) {
      areas = next;
      overlay.draw();
    },
    remove() {
      idle.remove();
      overlay.setMap(null);
    },
  };
}

export const DeliveryMapCanvas: React.FC<DeliveryMapCanvasProps> = (props) => {
  const {
    isRTL,
    branches,
    areas,
    selectedId,
    editable,
    selectedPin,
    draft,
    asking,
    customer,
    coveredBy,
    focus,
  } = props;
  const container = useRef<HTMLDivElement | null>(null);
  const [map, setMap] = useState<google.maps.Map | null>(null);
  const [zoom, setZoom] = useState<number>(mapConfig.defaultZoom);
  // Google listeners outlive a render; they always call the newest handlers.
  const latest = useRef(props);
  latest.current = props;

  useEffect(() => {
    let cancelled = false;
    const fail = () =>
      latest.current.onError(isRTL ? 'تعذّر تحميل خرائط Google.' : 'Google Maps failed to load.');
    loadGoogleMaps(isRTL)
      .then(() => {
        if (cancelled || !container.current) return;
        const next = new window.google!.maps.Map(container.current, {
          center: mapConfig.defaultCenter,
          zoom: mapConfig.defaultZoom,
          gestureHandling: 'greedy',
          clickableIcons: false,
          streetViewControl: false,
          mapTypeControl: false,
          fullscreenControl: false,
        });
        next.addListener('click', (e: google.maps.MapMouseEvent) => {
          if (e.latLng) latest.current.onTap(e.latLng.toJSON());
        });
        next.addListener('zoom_changed', () => setZoom(next.getZoom() ?? mapConfig.defaultZoom));
        setMap(next);
      })
      .catch(fail);
    // The Maps API has no destroy(); dropping the reference releases the map.
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (!map || focus.points.length === 0) return;
    if (focus.points.length === 1) {
      map.setCenter(focus.points[0]);
      map.setZoom(focus.zoom ?? 14);
      return;
    }
    const bounds = new window.google!.maps.LatLngBounds();
    focus.points.forEach((p) => bounds.extend(p));
    map.fitBounds(bounds, 40);
  }, [map, focus]);

  const drawing = draft !== null;
  useEffect(() => {
    map?.setOptions({
      draggableCursor: drawing || asking ? 'crosshair' : null,
      disableDoubleClickZoom: drawing,
    });
  }, [map, drawing, asking]);

  // --- uncovered streets ---------------------------------------------------
  const uncovered = useRef<ReturnType<typeof createUncoveredLayer> | null>(null);
  useEffect(() => {
    if (!map) return;
    const layer = createUncoveredLayer(map);
    uncovered.current = layer;
    return () => {
      layer.remove();
      uncovered.current = null;
    };
  }, [map]);
  useEffect(() => {
    uncovered.current?.show(coveredBy);
  }, [map, coveredBy]);

  // --- areas ---------------------------------------------------------------
  const shapes = useRef(new Map<string, { polygon: google.maps.Polygon; rings: LngLat[][] }>());
  useEffect(() => {
    if (!map) return;
    const g = window.google!.maps;
    const known = shapes.current;
    const byId = new Map(branches.map((b) => [b.id, b]));

    const load = (id: string, rings: LngLat[][]) => {
      const entry = known.get(id)!;
      entry.rings = rings;
      entry.polygon.setPaths(rings.map((ring) => ring.map(at)));
      // Read ONLY the pin that moved. Every other pin keeps the exact number it
      // was stored with, so an untouched stretch of border is saved unchanged.
      entry.polygon.getPaths().forEach((path, r) => {
        const change = (edit: (ring: LngLat[]) => void) => {
          const next = entry.rings.map((ring, i) => (i === r ? [...ring] : ring));
          edit(next[r]);
          if (latest.current.onReshape(id, next)) entry.rings = next;
          // After Google has finished its own drag, or it leaves the refused shape drawn.
          else
            setTimeout(() => {
              if (known.has(id)) load(id, entry.rings);
            }, 0);
        };
        path.addListener('set_at', (i: number) =>
          change((ring) => {
            ring[i] = toPin(path.getAt(i).toJSON());
          }),
        );
        path.addListener('insert_at', (i: number) =>
          change((ring) => {
            ring.splice(i, 0, toPin(path.getAt(i).toJSON()));
          }),
        );
      });
    };

    for (const [id, { polygon }] of known) {
      if (!areas.some((a) => a.id === id)) {
        polygon.setMap(null);
        known.delete(id);
      }
    }
    for (const area of areas) {
      const branch = area.branchId ? byId.get(area.branchId) : undefined;
      const selected = area.id === selectedId;
      const color = branch ? branch.color : INK;
      const working = branch ? branch.delivers && branch.open : true;
      const options: google.maps.PolygonOptions = {
        fillColor: color,
        strokeColor: color,
        fillOpacity: selected ? 0.34 : working ? 0.24 : 0.1,
        strokeWeight: selected ? 4 : 2.5,
        strokeOpacity: working || selected ? 1 : 0.55,
        zIndex: selected ? 2 : 1,
        clickable: !drawing,
        editable: selected && editable && !drawing,
      };
      if (!known.has(area.id)) {
        const polygon = new g.Polygon({ map });
        polygon.addListener('click', (e: google.maps.PolyMouseEvent) => {
          if (e.vertex !== undefined) latest.current.onPinTap(area.id, e.path ?? 0, e.vertex);
          else if (e.latLng && e.edge === undefined) latest.current.onTap(e.latLng.toJSON());
        });
        known.set(area.id, { polygon, rings: [] });
      }
      const entry = known.get(area.id)!;
      if (JSON.stringify(entry.rings) !== JSON.stringify(area.rings)) load(area.id, area.rings);
      entry.polygon.setOptions(options);
    }
  }, [map, areas, branches, selectedId, editable, drawing]);

  // --- branches ------------------------------------------------------------
  const named = zoom >= NAMES_FROM_ZOOM;
  useEffect(() => {
    if (!map) return;
    const g = window.google!.maps;
    const markers = branches.map(
      (b) =>
        new g.Marker({
          map,
          position: { lat: b.lat, lng: b.lng },
          title: b.name,
          clickable: !drawing,
          zIndex: 10,
          icon: {
            path: PIN_PATH,
            fillColor: b.color,
            fillOpacity: 1,
            strokeColor: WHITE,
            strokeWeight: 2,
            labelOrigin: new g.Point(0, 11),
          },
          label: named
            ? {
                text: b.name,
                color: INK,
                fontSize: '13px',
                fontWeight: '700',
                className: 'delivery-map-name',
              }
            : undefined,
        }),
    );
    markers.forEach((m) =>
      m.addListener('click', (e: google.maps.MapMouseEvent) => {
        if (e.latLng) latest.current.onTap(e.latLng.toJSON());
      }),
    );
    return () => markers.forEach((m) => m.setMap(null));
  }, [map, branches, named, drawing]);

  // --- the area being drawn --------------------------------------------------
  useEffect(() => {
    if (!map || !draft) return;
    const g = window.google!.maps;
    const line = new g.Polyline({
      map,
      path: draft.map(at),
      strokeColor: INK,
      strokeWeight: 3,
      clickable: false,
      zIndex: 20,
    });
    const dash = { path: 'M 0,-1 0,1', strokeColor: INK, strokeOpacity: 0.8, scale: 3 };
    const toCursor = new g.Polyline({
      map,
      clickable: false,
      strokeOpacity: 0,
      zIndex: 20,
      icons: [{ icon: dash, offset: '0', repeat: '14px' }],
    });
    const closable = draft.length >= 3;
    const pins = draft.map(
      (p, i) =>
        new g.Marker({
          map,
          position: at(p),
          clickable: i === 0 && closable,
          zIndex: 30,
          title: i === 0 && closable ? (isRTL ? 'أغلق المنطقة' : 'Close the area') : undefined,
          icon: {
            path: g.SymbolPath.CIRCLE,
            scale: i === 0 && closable ? 11 : 6,
            fillColor: i === 0 && closable ? INK : WHITE,
            fillOpacity: 1,
            strokeColor: i === 0 && closable ? WHITE : INK,
            strokeWeight: 3,
          },
        }),
    );
    if (closable) pins[0].addListener('click', () => latest.current.onCloseDraft());
    const move = map.addListener('mousemove', (e: google.maps.MapMouseEvent) => {
      const last = draft[draft.length - 1];
      if (last && e.latLng) toCursor.setPath([at(last), e.latLng.toJSON()]);
    });
    return () => {
      move.remove();
      line.setMap(null);
      toCursor.setMap(null);
      pins.forEach((p) => p.setMap(null));
    };
  }, [map, draft, isRTL]);

  // --- the chosen pin, and the customer being tried --------------------------
  useEffect(() => {
    if (!map || !selectedPin) return;
    const g = window.google!.maps;
    const marker = new g.Marker({
      map,
      position: at(selectedPin),
      clickable: false,
      zIndex: 30,
      icon: {
        path: g.SymbolPath.CIRCLE,
        scale: 9,
        fillColor: RED,
        fillOpacity: 1,
        strokeColor: WHITE,
        strokeWeight: 3,
      },
    });
    return () => marker.setMap(null);
  }, [map, selectedPin]);

  useEffect(() => {
    if (!map || !customer) return;
    const g = window.google!.maps;
    const marker = new g.Marker({
      map,
      position: customer.point,
      clickable: false,
      zIndex: 40,
      icon: {
        path: PIN_PATH,
        fillColor: RED,
        fillOpacity: 1,
        strokeColor: WHITE,
        strokeWeight: 2,
        scale: 1.25,
      },
    });
    const line =
      customer.branch &&
      new g.Polyline({
        map,
        path: [customer.point, customer.branch],
        strokeColor: INK,
        strokeWeight: 3,
        clickable: false,
        zIndex: 20,
      });
    return () => {
      marker.setMap(null);
      line?.setMap(null);
    };
  }, [map, customer]);

  // Google labels its own region inside, so this one stays plain.
  return <div ref={container} data-testid="delivery-map" className="size-full bg-con-surface-2" />;
};
