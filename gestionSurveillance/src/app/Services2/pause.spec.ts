import { TestBed } from '@angular/core/testing';

import { Pause } from './pause';

describe('Pause', () => {
  let service: Pause;

  beforeEach(() => {
    TestBed.configureTestingModule({});
    service = TestBed.inject(Pause);
  });

  it('should be created', () => {
    expect(service).toBeTruthy();
  });
});
