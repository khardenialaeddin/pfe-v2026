import { ComponentFixture, TestBed } from '@angular/core/testing';

import { CardEmp } from './card-emp';

describe('CardEmp', () => {
  let component: CardEmp;
  let fixture: ComponentFixture<CardEmp>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [CardEmp]
    })
    .compileComponents();

    fixture = TestBed.createComponent(CardEmp);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });
});
