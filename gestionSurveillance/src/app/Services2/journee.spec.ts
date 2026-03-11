import { TestBed } from '@angular/core/testing';

import { Journee } from './journee';

describe('Journee', () => {
  let service: Journee;

  beforeEach(() => {
    TestBed.configureTestingModule({});
    service = TestBed.inject(Journee);
  });

  it('should be created', () => {
    expect(service).toBeTruthy();
  });
});
