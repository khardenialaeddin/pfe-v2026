import { TestBed } from '@angular/core/testing';
import { HttpClientTestingModule } from '@angular/common/http/testing';
import { EmployeService } from './employe';  // ✅ Correction ici

describe('EmployeService', () => {
  let service: EmployeService;  // ✅ Correction ici

  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [HttpClientTestingModule]  // ✅ Ajout ici
    });
    service = TestBed.inject(EmployeService);  // ✅ Correction ici
  });

  it('should be created', () => {
    expect(service).toBeTruthy();
  });
});