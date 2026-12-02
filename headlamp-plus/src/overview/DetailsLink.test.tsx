import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';

vi.mock('@kinvolk/headlamp-plugin/lib', () => ({ Router: { createRouteURL: () => '/' } }));
// Headlamp's Link puts the object it gets into its cache, so the details page would render a
// name-only object (an event's involvedObjectInstance) and crash. DetailsLink must not use it.
vi.mock('@kinvolk/headlamp-plugin/lib/CommonComponents', () => ({
  Link: () => {
    throw new Error("Headlamp's Link must not be used for name-only objects");
  },
}));

import { DetailsLink } from './blocks';

describe('DetailsLink', () => {
  it('links to the details page without handing over the object', () => {
    const object = {
      getName: () => 'web-1',
      getDetailsLink: () => '/c/test/pods/shop/web-1',
    };
    render(
      <MemoryRouter>
        <DetailsLink object={object} />
      </MemoryRouter>
    );
    expect(screen.getByText('web-1').closest('a')?.getAttribute('href')).toBe(
      '/c/test/pods/shop/web-1'
    );
  });
});
