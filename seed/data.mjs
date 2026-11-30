// Obviously fake sample content for local development and staging.
// Used by scripts/seed.mjs and scripts/fetch-seed-images.mjs.

export const projects = [
  {
    title: 'Sample Project One',
    slug: 'sample-project-one',
    status: 'published',
    created_at: '2026-01-03 12:00:00',
    description:
      'This is **fake sample content** for testing.\n\n- It has a list\n- And a [link](https://example.com)\n\nNothing here describes real work.',
    images: [
      { name: 'one-1', color: '2f5d50', alt: 'Sample image with custom alt text' },
      { name: 'one-2', color: '8a4b2a', alt: '' },
      { name: 'one-3', color: '34507a', alt: '' },
      { name: 'one-4', color: '6b3a6e', alt: '' },
    ],
  },
  {
    title: 'Sample Project Two',
    slug: 'sample-project-two',
    status: 'published',
    created_at: '2026-01-02 12:00:00',
    description: 'A second fake project, so the grid has more than one card.',
    images: [
      { name: 'two-1', color: '7a6a1f', alt: '' },
      { name: 'two-2', color: '1f6a7a', alt: '' },
      { name: 'two-3', color: '7a1f3d', alt: '' },
    ],
  },
  {
    title: 'Sample Draft Project',
    slug: 'sample-draft-project',
    status: 'draft',
    created_at: '2026-01-01 12:00:00',
    description: 'A fake draft. It must never appear on the public site.',
    images: [
      { name: 'draft-1', color: '444444', alt: '' },
      { name: 'draft-2', color: '777777', alt: '' },
    ],
  },
];

export const testimonials = [
  {
    quote: 'This is a sample testimonial for testing. No real person said this.',
    name: 'Sample Person',
    company: 'Fake Company LLC',
    published: 1,
  },
  {
    quote: 'A second sample testimonial, from someone with no company.',
    name: 'Sample Individual',
    company: '',
    published: 1,
  },
  {
    quote: 'An unpublished sample testimonial. It must not appear on the site.',
    name: 'Sample Hidden',
    company: '',
    published: 0,
  },
];

// The three variant sizes every project image is stored in.
export const variants = [
  { width: 480, height: 360 },
  { width: 960, height: 720 },
  { width: 1920, height: 1440 },
];

/** R2 key base for a seed image; variants are "<key>-<width>.webp". */
export const seedKey = (name) => `seed-${name}`;
