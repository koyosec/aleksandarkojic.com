import { describe, expect, test } from 'vitest';
import { homelab } from '../../src/data/homelab';
import type { Diagram } from '../../src/lib/diagram';
import { type Box, largeLayout, type Layout, miniLayout, type Point, smallLayout, splitLabel } from '../../src/lib/diagram-layout';

type Drawing = Pick<Layout, 'nodes' | 'groups' | 'links'>;

const box = (layout: Drawing, id: string): Box => {
  const found = layout.nodes.find(({ node }) => node.id === id);
  if (!found) throw new Error(`${id} is not drawn`);
  return found.box;
};
const route = (layout: Drawing, id: string): Point[] => {
  const found = layout.links.find(({ ids }) => ids.includes(id));
  if (!found) throw new Error(`${id} is not drawn`);
  return found.points;
};
const overlap = (a: Box, b: Box) =>
  a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom;
const inside = (inner: Box, outer: Box) =>
  inner.left >= outer.left && inner.right <= outer.right && inner.top >= outer.top && inner.bottom <= outer.bottom;

// Two devices, one of them running two services.
function example(): Diagram {
  return {
    nodes: [
      { id: 'phone', label: 'Phone', x: 100, y: 100, small: { x: 60, y: 50 }, why: '' },
      { id: 'server', label: 'Server', x: 400, y: 100, small: { x: 260, y: 50 }, why: '' },
      { id: 'web', label: 'Web', x: 400, y: 100, why: '', parent: 'server', group: 'apps' },
      { id: 'mail', label: 'Mail', x: 400, y: 160, why: '', parent: 'server', group: 'apps' },
    ],
    groups: [{ id: 'apps', label: 'Apps' }],
    links: [
      { id: 'phone-web', from: 'phone', to: 'web', label: 'HTTPS', kind: 'logical' },
      { id: 'phone-mail', from: 'phone', to: 'mail', label: 'IMAP', kind: 'physical', via: [[100, 160]] },
      { id: 'web-mail', from: 'web', to: 'mail', label: 'Alerts', kind: 'logical' },
    ],
    steps: [],
    miniNodeIds: [],
  };
}

describe('largeLayout', () => {
  test('draws a device around its groups, and a group around its services', () => {
    const layout = largeLayout(example());
    expect(layout.groups.map(({ group }) => group.id)).toEqual(['apps']);
    const area = layout.groups[0].box;
    expect(inside(box(layout, 'web'), area)).toBe(true);
    expect(inside(box(layout, 'mail'), area)).toBe(true);
    expect(inside(area, box(layout, 'server'))).toBe(true);
  });

  test('draws a straight link between the facing sides of two nodes', () => {
    const layout = largeLayout(example());
    expect(route(layout, 'phone-web')).toEqual([
      [box(layout, 'phone').right, 100],
      [box(layout, 'web').left, 100],
    ]);
  });

  test('takes a link through its via points', () => {
    const layout = largeLayout(example());
    expect(route(layout, 'phone-mail')).toEqual([
      [100, box(layout, 'phone').bottom],
      [100, 160],
      [box(layout, 'mail').left, 160],
    ]);
  });
});

describe('smallLayout', () => {
  test('draws devices only, at their own small positions', () => {
    const layout = smallLayout(example());
    expect(layout.nodes.map(({ node }) => node.id)).toEqual(['phone', 'server']);
    expect(layout.groups).toEqual([]);
    const phone = box(layout, 'phone');
    expect([(phone.left + phone.right) / 2, (phone.top + phone.bottom) / 2]).toEqual([60, 50]);
  });

  test('ends service links at the device and draws one line per pair of devices', () => {
    const layout = smallLayout(example());
    expect(layout.links.map(({ ids }) => ids)).toEqual([['phone-web', 'phone-mail']]);
    expect(route(layout, 'phone-web')).toEqual([
      [box(layout, 'phone').right, 50],
      [box(layout, 'server').left, 50],
    ]);
  });
});

describe('miniLayout', () => {
  test('draws the listed devices in the order of the list', () => {
    const layout = miniLayout({ ...example(), miniNodeIds: ['server', 'phone'] });
    expect(layout.nodes.map(({ node }) => node.id)).toEqual(['server', 'phone']);
    expect(layout.links.map(({ ids }) => ids)).toEqual([['phone-web', 'phone-mail']]);
  });

  test('leaves out links to devices that are not listed', () => {
    const layout = miniLayout({ ...example(), miniNodeIds: ['server'] });
    expect(layout.nodes.map(({ node }) => node.id)).toEqual(['server']);
    expect(layout.links).toEqual([]);
  });

  test('moves a device to its mini position and drops the detours made for the old one', () => {
    const diagram = { ...example(), miniNodeIds: ['server', 'phone'] };
    diagram.nodes[0].mini = { x: 60, y: 60 };
    diagram.links[0].smallVia = [[60, 90]];
    const layout = miniLayout(diagram);
    expect(route(layout, 'phone-web')).toEqual([
      [box(layout, 'phone').right, 60],
      [box(layout, 'server').left, 60],
    ]);
  });
});

describe('the kind of a line', () => {
  test('is the kind of its link in the large drawing', () => {
    expect(largeLayout(example()).links.map(({ kind }) => kind)).toEqual(['logical', 'physical', 'logical']);
  });
  test('is physical in the small drawing when one of its links is', () => {
    expect(smallLayout(example()).links.map(({ kind }) => kind)).toEqual(['physical']);
  });
});

describe('splitLabel', () => {
  test('keeps a short label on one line', () => {
    expect(splitLabel('Phone', 13)).toEqual(['Phone']);
  });
  test('splits a long label at the space nearest its middle', () => {
    expect(splitLabel('USB storage (2×4 TB)', 13)).toEqual(['USB storage', '(2×4 TB)']);
    expect(splitLabel('WireGuard via Tailscale', 13)).toEqual(['WireGuard via', 'Tailscale']);
  });
  test('leaves one long word alone', () => {
    expect(splitLabel('Unsplittableword', 5)).toEqual(['Unsplittableword']);
  });
});

// These catch a badly placed device, service or link in src/data/homelab.ts.
describe.each([
  ['large', largeLayout(homelab)],
  ['small', smallLayout(homelab)],
  ['mini', miniLayout(homelab)],
])('the %s homelab drawing', (_name, layout: Drawing) => {
  // A service lies on top of its own device on purpose.
  const related = (a: string, b: string) =>
    layout.nodes.some(({ node }) => (node.id === a && node.parent === b) || (node.id === b && node.parent === a));

  test('has no overlapping nodes', () => {
    const clashes = layout.nodes.flatMap((a, index) =>
      layout.nodes
        .slice(index + 1)
        .filter((b) => !related(a.node.id, b.node.id) && overlap(a.box, b.box))
        .map((b) => `${a.node.id} and ${b.node.id}`),
    );
    expect(clashes).toEqual([]);
  });

  test('has no overlapping groups', () => {
    const clashes = layout.groups.flatMap((a, index) =>
      layout.groups
        .slice(index + 1)
        .filter((b) => overlap(a.box, b.box))
        .map((b) => `${a.group.id} and ${b.group.id}`),
    );
    expect(clashes).toEqual([]);
  });

  test('has only horizontal and vertical lines', () => {
    const slanted = layout.links.filter(({ points }) =>
      points.some(([x, y], i) => i > 0 && x !== points[i - 1][0] && y !== points[i - 1][1]),
    );
    expect(slanted.map(({ ids }) => ids[0])).toEqual([]);
  });

  test('has no link running across a node it does not belong to', () => {
    const parentOf = (id: string) => homelab.nodes.find((node) => node.id === id)?.parent;
    const crossings = layout.links.flatMap(({ ids, from, to, points }) => {
      const own = [from, to, parentOf(from), parentOf(to)];
      return layout.nodes
        .filter(({ node }) => !own.includes(node.id))
        .filter(({ box: b }) =>
          points.slice(1).some(([x, y], i) => {
            const [px, py] = points[i];
            const line = { left: Math.min(x, px), right: Math.max(x, px), top: Math.min(y, py), bottom: Math.max(y, py) };
            return line.left < b.right && line.right > b.left && line.top < b.bottom && line.bottom > b.top;
          }),
        )
        .map(({ node }) => `${ids[0]} crosses ${node.id}`);
    });
    expect(crossings).toEqual([]);
  });

  test('has no link running through the title of a group', () => {
    const crossings = layout.links.flatMap(({ ids, points }) =>
      layout.groups
        .filter(({ group, box: b }) => {
          // About 7.5 wide per letter, in the strip above the services.
          const titleEnd = b.left + 10 + group.label.length * 7.5;
          return points.slice(1).some(([x, y], i) => {
            const [px, py] = points[i];
            return x === px && x > b.left && x < titleEnd && Math.min(y, py) < b.top + 18 && Math.max(y, py) > b.top + 8;
          });
        })
        .map(({ group }) => `${ids[0]} crosses the title ${group.label}`),
    );
    expect(crossings).toEqual([]);
  });

});

describe.each([
  ['large', largeLayout(homelab)],
  ['small', smallLayout(homelab)],
])('the %s homelab drawing', (_name, layout) => {
  test('has a free spot for the legend', () => {
    const { legend } = layout;
    expect(layout.nodes.filter(({ box: b }) => overlap(b, legend)).map(({ node }) => node.id)).toEqual([]);
    const crossing = layout.links.filter(({ points }) =>
      points.slice(1).some(([x, y], i) => {
        const [px, py] = points[i];
        const line = { left: Math.min(x, px), right: Math.max(x, px), top: Math.min(y, py), bottom: Math.max(y, py) };
        return line.left < legend.right && line.right > legend.left && line.top < legend.bottom && line.bottom > legend.top;
      }),
    );
    expect(crossing.map(({ ids }) => ids[0])).toEqual([]);
  });

  test('stays inside its canvas', () => {
    const canvas = { left: 0, top: 0, right: layout.width, bottom: layout.height };
    expect(layout.nodes.filter(({ box: b }) => !inside(b, canvas)).map(({ node }) => node.id)).toEqual([]);
    expect(inside(layout.legend, canvas)).toBe(true);
  });
});

test('the small homelab drawing shows all eight devices', () => {
  expect(smallLayout(homelab).nodes).toHaveLength(8);
});

describe('the mini homelab drawing', () => {
  const layout = miniLayout(homelab);

  test('has the same margin on every side', () => {
    const { left, width, height, nodes } = layout;
    expect(Math.min(...nodes.map(({ box: b }) => b.left)) - left).toBe(2);
    expect(left + width - Math.max(...nodes.map(({ box: b }) => b.right))).toBe(2);
    expect(Math.min(...nodes.map(({ box: b }) => b.top))).toBe(2);
    expect(height - Math.max(...nodes.map(({ box: b }) => b.bottom))).toBe(2);
  });

  // Without the switch the router and the server would hang in the air.
  test('has a cable all the way from the internet to the drives', () => {
    const reached = new Set(['internet']);
    const cables = layout.links.filter(({ kind }) => kind === 'physical');
    for (const _ of cables) {
      for (const { from, to } of cables) {
        if (reached.has(from)) reached.add(to);
        if (reached.has(to)) reached.add(from);
      }
    }
    expect([...reached].sort()).toEqual(['internet', 'router', 'server', 'storage', 'switch']);
  });
});
