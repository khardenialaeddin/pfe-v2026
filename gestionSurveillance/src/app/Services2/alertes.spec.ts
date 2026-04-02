import { TestBed } from '@angular/core/testing';

import { Alertes } from './alertes';

describe('Alertes', () => {
  let service: Alertes;

  beforeEach(() => {
    TestBed.configureTestingModule({});
    service = TestBed.inject(Alertes);
  });

  it('should be created', () => {
    expect(service).toBeTruthy();
  });
});
