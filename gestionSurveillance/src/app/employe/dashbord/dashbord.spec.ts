import { ComponentFixture, TestBed } from '@angular/core/testing';

import { DashbordEmp } from './dashbord';

describe('Dashbord', () => {
  let component: DashbordEmp;
  let fixture: ComponentFixture<DashbordEmp>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [DashbordEmp]
    })
    .compileComponents();

    fixture = TestBed.createComponent(DashbordEmp);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });
});
