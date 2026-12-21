import { describe, expect, test } from 'vitest';
import { findSensitive } from '../../scripts/opsec.mjs';
import { homelab } from '../../src/data/homelab';
import { describeDiagram, type Diagram, focusFor, validateDiagram } from '../../src/lib/diagram';

// A small correct diagram. Each test below breaks one thing in a fresh copy.
function smallDiagram(): Diagram {
  return {
    nodes: [
      { id: 'server', label: 'Server', x: 1, y: 1, why: 'Runs things.' },
      { id: 'phone', label: 'Phone', x: 2, y: 2, why: 'Calls home.' },
      { id: 'web', label: 'Web', x: 3, y: 3, why: 'Serves pages.', parent: 'server', group: 'apps' },
    ],
    groups: [{ id: 'apps', label: 'Apps' }],
    links: [{ id: 'phone-web', from: 'phone', to: 'web', label: 'HTTPS', kind: 'logical' }],
    steps: [
      { id: 'overview', title: 'All', paragraphs: ['Everything.'], featured: 'server', nodes: ['server', 'phone', 'web'], links: ['phone-web'] },
      { id: 'visit', title: 'A visit', paragraphs: ['One visit.'], featured: 'server', nodes: ['server', 'phone', 'web'], links: ['phone-web'] },
    ],
    miniNodeIds: ['server', 'phone'],
  };
}

describe('validateDiagram', () => {
  test('accepts a correct diagram', () => {
    expect(validateDiagram(smallDiagram())).toEqual([]);
  });

  // Name of the problem, how to cause it, and the words the message must contain.
  test.each<[string, (d: Diagram) => void, string[]]>([
    ['a link from an unknown node', (d) => (d.links[0].from = 'ghost'), ['phone-web', 'ghost']],
    ['a link to an unknown node', (d) => (d.links[0].to = 'ghost'), ['phone-web', 'ghost']],
    ['two nodes with the same id', (d) => d.nodes.push({ ...d.nodes[0] }), ['duplicate', 'server']],
    ['two groups with the same id', (d) => d.groups.push({ ...d.groups[0] }), ['duplicate', 'apps']],
    ['two links with the same id', (d) => d.links.push({ ...d.links[0] }), ['duplicate', 'phone-web']],
    ['two steps with the same id', (d) => d.steps.push({ ...d.steps[1] }), ['duplicate', 'visit']],
    ['a step with an unknown node', (d) => d.steps[1].nodes.push('ghost'), ['visit', 'ghost']],
    ['a step with an unknown link', (d) => d.steps[1].links.push('nope'), ['visit', 'nope']],
    ['a featured node that does not exist', (d) => (d.steps[1].featured = 'ghost'), ['visit', 'features', 'ghost']],
    [
      'a featured node that the step does not highlight',
      (d) => {
        d.steps[1].featured = 'phone';
        d.steps[1].nodes = ['server', 'web'];
        d.steps.push({ ...d.steps[1], id: 'call', featured: 'phone', nodes: ['phone'] });
      },
      ['visit', 'features', 'phone'],
    ],
    ['a node without a label', (d) => (d.nodes[1].label = ''), ['phone', 'label']],
    ['a group with a blank label', (d) => (d.groups[0].label = ' '), ['apps', 'label']],
    ['a link without a label', (d) => (d.links[0].label = ''), ['phone-web', 'label']],
    ['a mini diagram entry that is not a node', (d) => d.miniNodeIds.push('ghost'), ['mini', 'ghost']],
    ['a parent that does not exist', (d) => (d.nodes[2].parent = 'ghost'), ['web', 'ghost']],
    [
      'a parent that itself has a parent',
      (d) => {
        d.nodes.push({ id: 'plugin', label: 'Plugin', x: 4, y: 4, why: 'Extends.', parent: 'web', group: 'apps' });
        d.steps[1].nodes.push('plugin');
      },
      ['plugin', 'web', 'one level'],
    ],
    ['a parent without a group', (d) => delete d.nodes[2].group, ['web', 'group']],
    ['a group without a parent', (d) => delete d.nodes[2].parent, ['web', 'parent']],
    ['an unknown group', (d) => (d.nodes[2].group = 'nope'), ['web', 'nope']],
    ['a node that only the overview mentions', (d) => (d.steps[1].nodes = ['server', 'phone']), ['web', 'overview']],
  ])('reports %s', (_name, breakIt, words) => {
    const diagram = smallDiagram();
    breakIt(diagram);
    const errors = validateDiagram(diagram);
    expect(errors).toHaveLength(1);
    for (const word of words) expect(errors[0].toLowerCase()).toContain(word);
  });
});

describe('focusFor', () => {
  test('returns the nodes and links of a step', () => {
    expect(focusFor('remote-access', homelab)).toEqual({
      nodes: new Set(['phone', 'server', 'tailscale', 'ssh', 'pihole', 'unbound', 'internet']),
      links: new Set([
        'phone-tailscale',
        'tailscale-ssh',
        'tailscale-pihole',
        'pihole-unbound',
        'unbound-internet',
        'tailscale-internet',
      ]),
    });
  });

  test('returns nothing for an unknown step', () => {
    expect(focusFor('missing', homelab)).toEqual({ nodes: new Set(), links: new Set() });
  });
});

describe('describeDiagram', () => {
  test('puts every node and link into words', () => {
    expect(describeDiagram(smallDiagram())).toBe('Devices: Server, Phone. Running on Server: Web. Logical links: Phone to Web, HTTPS.');
  });
});

describe('the homelab data', () => {
  test('has no broken references', () => {
    expect(validateDiagram(homelab)).toEqual([]);
  });

  test('tells the story in this order', () => {
    expect(homelab.steps.map((step) => step.id)).toEqual([
      'overview',
      'dns',
      'remote-access',
      'storage',
      'media',
      'jarvis',
      'operations',
      'threat-model',
    ]);
  });

  test('shows whole service groups in the last two steps', () => {
    expect(focusFor('operations', homelab).nodes).toEqual(
      new Set([
        'server', 'storage', 'updates',
        'portainer', 'cockpit', 'disk-watchdog', 'smart', 'backup', 'health-checks', 'alerts',
      ]),
    );
    expect(focusFor('threat-model', homelab).nodes).toEqual(
      new Set([
        'internet', 'router', 'phone', 'server',
        'tailscale', 'ssh',
        'ufw', 'docker-guard', 'fail2ban', 'updates',
      ]),
    );
  });

  test('features one node in every step', () => {
    expect(Object.fromEntries(homelab.steps.map((step) => [step.id, step.featured]))).toEqual({
      overview: 'server',
      dns: 'unbound',
      'remote-access': 'tailscale',
      storage: 'storage',
      media: 'jellyfin',
      jarvis: 'jarvis',
      operations: 'disk-watchdog',
      'threat-model': 'docker-guard',
    });
  });

  test('marks cables, fiber and Wi-Fi as physical and the rest as logical', () => {
    const physical = homelab.links.filter((link) => link.kind === 'physical').map((link) => link.id);
    expect(physical.toSorted()).toEqual([
      'internet-router', 'router-lan', 'router-switch', 'server-storage',
      'switch-lan', 'switch-server', 'switch-workstation',
    ]);
  });

  test('streams to the TV over Wi-Fi, not through its own cable', () => {
    const wifi = homelab.links.find((link) => link.id === 'router-lan');
    expect(wifi).toEqual({ id: 'router-lan', from: 'router', to: 'lan', label: 'Wi-Fi', kind: 'physical' });
    expect(focusFor('media', homelab)).toEqual({
      nodes: new Set(['server', 'storage', 'jellyfin', 'lan', 'router', 'switch']),
      links: new Set([
        'server-storage', 'jellyfin-storage', 'lan-jellyfin',
        'router-lan', 'router-switch', 'switch-server',
      ]),
    });
    // Some of the other devices are wired and some are on Wi-Fi.
    expect([...focusFor('dns', homelab).links]).toEqual(expect.arrayContaining(['router-lan', 'switch-lan']));
  });

  test('explains the power cut and the shared controller at the storage', () => {
    const storage = homelab.nodes.find((node) => node.id === 'storage');
    expect(storage?.broke).toMatch(/power cut/);
    expect(storage?.broke).toMatch(/battery/);
    expect(storage?.broke).toMatch(/one controller.*single point of failure/);
  });

  test('gives root access as a fact about Portainer, not as a future change', () => {
    const portainer = homelab.nodes.find((node) => node.id === 'portainer');
    expect(portainer?.why).toMatch(/effectively root/);
    expect(portainer?.change).toBeUndefined();
  });

  test('contains no private network details', () => {
    // Indented, because without the space "x":1000 would look like a port.
    expect(findSensitive(JSON.stringify(homelab, null, 2))).toEqual([]);
  });
});
