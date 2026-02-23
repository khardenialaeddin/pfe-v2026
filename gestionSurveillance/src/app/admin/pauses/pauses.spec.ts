import { ComponentFixture, TestBed } from '@angular/core/testing';

import { Pauses } from './pauses';

describe('Pauses', () => {
  let component: Pauses;
  let fixture: ComponentFixture<Pauses>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [Pauses]
    })
    .compileComponents();

    fixture = TestBed.createComponent(Pauses);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });
});
