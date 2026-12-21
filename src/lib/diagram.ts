// The shape of the homelab diagram, a check for mistakes in its data, and the
// lookup of what each story step highlights. The data is in src/data/homelab.ts.

/** A device, or a service running on one. x and y are the centre of its shape. */
export type DiagramNode = {
  id: string;
  label: string;
  x: number;
  y: number;
  why: string;
  broke?: string;
  change?: string;
  /** Services only: the id of the device it runs on. */
  parent?: string;
  /** Services only: the id of the ServiceGroup it is drawn in. */
  group?: string;
};
export type ServiceGroup = { id: string; label: string };
export type DiagramLink = { id: string; from: string; to: string; label: string };
export type StoryStep = { id: string; title: string; paragraphs: string[]; nodes: string[]; links: string[] };
export type Diagram = {
  nodes: DiagramNode[];
  groups: ServiceGroup[];
  links: DiagramLink[];
  steps: StoryStep[];
  /** The few nodes shown in the small diagram on the home page. */
  miniNodeIds: string[];
};

function duplicateIds(kind: string, items: { id: string }[]): string[] {
  const ids = items.map((item) => item.id);
  const repeated = new Set(ids.filter((id, index) => ids.indexOf(id) !== index));
  return [...repeated].map((id) => `duplicate ${kind} id "${id}"`);
}

function emptyLabels(kind: string, items: { id: string; label: string }[]): string[] {
  return items.filter((item) => item.label.trim() === '').map((item) => `${kind} "${item.id}" has an empty label`);
}

/** Returns one readable message per mistake; an empty list means the data is fine. */
export function validateDiagram(d: Diagram): string[] {
  const nodes = new Map(d.nodes.map((node) => [node.id, node]));
  const groupIds = new Set(d.groups.map((group) => group.id));
  const linkIds = new Set(d.links.map((link) => link.id));

  const errors = [
    ...duplicateIds('node', d.nodes),
    ...duplicateIds('group', d.groups),
    ...duplicateIds('link', d.links),
    ...duplicateIds('step', d.steps),
    ...emptyLabels('node', d.nodes),
    ...emptyLabels('group', d.groups),
    ...emptyLabels('link', d.links),
  ];

  for (const { id, parent, group } of d.nodes) {
    if (parent !== undefined) {
      const device = nodes.get(parent);
      if (!device) errors.push(`node "${id}" has an unknown parent "${parent}"`);
      else if (device.parent !== undefined) {
        errors.push(`node "${id}" is inside "${parent}", which has a parent too; only one level is allowed`);
      }
      if (group === undefined) errors.push(`node "${id}" has a parent but no group`);
    }
    if (group !== undefined) {
      if (parent === undefined) errors.push(`node "${id}" has a group but no parent`);
      if (!groupIds.has(group)) errors.push(`node "${id}" has an unknown group "${group}"`);
    }
  }

  for (const { id, from, to } of d.links) {
    for (const end of [from, to]) {
      if (!nodes.has(end)) errors.push(`link "${id}" points to an unknown node "${end}"`);
    }
  }

  for (const step of d.steps) {
    for (const id of step.nodes) {
      if (!nodes.has(id)) errors.push(`step "${step.id}" lists an unknown node "${id}"`);
    }
    for (const id of step.links) {
      if (!linkIds.has(id)) errors.push(`step "${step.id}" lists an unknown link "${id}"`);
    }
  }

  // The overview lists everything, so it cannot show that a node was forgotten.
  const explained = new Set(d.steps.filter((step) => step.id !== 'overview').flatMap((step) => step.nodes));
  for (const id of nodes.keys()) {
    if (!explained.has(id)) errors.push(`node "${id}" is in no step except "overview"`);
  }

  for (const id of d.miniNodeIds) {
    if (!nodes.has(id)) errors.push(`the mini diagram lists an unknown node "${id}"`);
  }
  return errors;
}

/** What a story step highlights. An unknown step highlights nothing. */
export function focusFor(stepId: string, d: Diagram): { nodes: Set<string>; links: Set<string> } {
  const step = d.steps.find(({ id }) => id === stepId);
  return { nodes: new Set(step?.nodes), links: new Set(step?.links) };
}
