import { ComponentFixture, TestBed } from '@angular/core/testing';

import { Surveillance } from './surveillance';

describe('Surveillance', () => {
  let component: Surveillance;
  let fixture: ComponentFixture<Surveillance>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [Surveillance]
    })
    .compileComponents();

    fixture = TestBed.createComponent(Surveillance);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });
});
