// Text for the /methodology page.
//
// To fill in a section, add one string per paragraph to `paragraphs`, for example:
//   paragraphs: ['First paragraph.', 'Second paragraph.'],
// An empty list, or an empty version or date, shows "To be confirmed" on the page.
// Only add text that comes from the approved process document.

export type MethodologySection = {
  id: string;
  title: string;
  paragraphs: string[];
};

export const METHODOLOGY_SECTIONS: MethodologySection[] = [
  { id: 'inputs', title: 'What goes into the score', paragraphs: [] },
  { id: 'weights', title: 'Weights', paragraphs: [] },
  { id: 'data-sources', title: 'Data sources', paragraphs: [] },
  { id: 'missing-data', title: 'Missing data', paragraphs: [] },
  { id: 'limitations', title: 'Limitations', paragraphs: [] },
];

export const METHODOLOGY_VERSION = '';
export const METHODOLOGY_DATE = '';
