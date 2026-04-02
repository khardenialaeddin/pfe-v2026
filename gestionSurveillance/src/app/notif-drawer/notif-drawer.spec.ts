import { ComponentFixture, TestBed } from '@angular/core/testing';

import { NotifDrawer } from './notif-drawer';

describe('NotifDrawer', () => {
  let component: NotifDrawer;
  let fixture: ComponentFixture<NotifDrawer>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [NotifDrawer]
    })
    .compileComponents();

    fixture = TestBed.createComponent(NotifDrawer);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });
});
