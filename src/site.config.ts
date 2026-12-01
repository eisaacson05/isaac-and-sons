// The one place for business facts used across the site.

export const site = {
  domain: 'isaacandsonsdesign.com',
  url: 'https://isaacandsonsdesign.com',
  name: 'Isaac & Sons Design',
  owner: 'Eric Isaacson',
  tagline: 'Measure twice, make once.',
  description:
    'Custom wood products for businesses, designed and built to order in a one-person Minneapolis shop. One-offs, short runs and standing orders, prototyped first.',
  email: 'hello@isaacandsonsdesign.com',
  // Contact form notifications are sent from this address.
  fromEmail: 'website@isaacandsonsdesign.com',
  location: 'Minneapolis, MN',
  // Links with an empty URL are hidden.
  // TODO: add the Instagram profile URL.
  social: [{ label: 'Instagram', url: '' }],
};

// Static page images. These are placeholders until real photos are added.
// To replace one, run scripts/prepare-photo.sh (see README) and point `src`
// at the generated file, e.g. '/photos/portrait.jpg'.
export const staticImages = {
  portrait: {
    src: '/photos/portrait_b.png',
    width: 1200,
    height: 1500,
    alt: 'Eric Isaacson',
  },
  minnesota: {
    src: '/photos/minnesota.png',
    width: 1920,
    height: 1080,
    alt: 'Minnesota landscape',
  },
  social: {
    src: 'https://placehold.co/1200x630.png?text=1.91:1+1200x630',
    width: 1200,
    height: 630,
    alt: '',
  },
};
