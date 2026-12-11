import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { provideRouter } from '@angular/router';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { QuickExpensePage } from './quick-expense';
import { ToastService } from '../../core/toast.service';
import { TransactionEditorService } from '../../core/transaction-editor.service';
import {
  CategoryResponse,
  TagResponse,
  TransactionResponse,
  TransactionTypeResponse,
} from '../../core/models';

const TYPES: TransactionTypeResponse[] = [
  { id: 1, name: 'Ingreso', code: 'INCOME' },
  { id: 2, name: 'Egreso', code: 'EXPENSE' },
];

const CATEGORIES: CategoryResponse[] = [
  { id: 4, name: 'Comida', appliesTo: 'EXPENSE', isSystem: false, transactionCount: 12 },
  { id: 5, name: 'Sueldo', appliesTo: 'INCOME', isSystem: false, transactionCount: 3 },
];

const TAGS: TagResponse[] = [{ id: 1, name: 'gab', transactionCount: 4 }];

const CREATED: TransactionResponse = {
  id: 30,
  amount: 18.5,
  currency: 'PEN',
  description: 'Almuerzo',
  date: '2026-12-11T13:00:00',
  transactionType: TYPES[1],
  category: CATEGORIES[0],
  tags: [],
};

describe('QuickExpensePage', () => {
  let fixture: ComponentFixture<QuickExpensePage>;
  let http: HttpTestingController;
  let toasts: ToastService;

  function host(): HTMLElement {
    return fixture.nativeElement as HTMLElement;
  }

  function answerCatalogues(): void {
    http.expectOne('/transaction-types').flush(TYPES);
    http.expectOne('/categories').flush(CATEGORIES);
    http.expectOne('/tags').flush(TAGS);
    fixture.detectChanges();
  }

  function amountField(): HTMLInputElement {
    return host().querySelector<HTMLInputElement>('#quickAmount')!;
  }

  function typeAmount(value: string): void {
    amountField().value = value;
    amountField().dispatchEvent(new Event('input'));
    fixture.detectChanges();
  }

  function typeDescription(value: string): void {
    const field = host().querySelector<HTMLInputElement>('#quickDescription')!;
    field.value = value;
    field.dispatchEvent(new Event('input'));
    fixture.detectChanges();
  }

  function pickFirstCategory(): void {
    host().querySelector<HTMLButtonElement>('.fs-picker__option')!.click();
    fixture.detectChanges();
  }

  function submit(): void {
    host().querySelector('form')!.dispatchEvent(new Event('submit'));
    fixture.detectChanges();
  }

  function submitButton(): HTMLButtonElement {
    return host().querySelector<HTMLButtonElement>('.fs-quick__submit')!;
  }

  function mount(): void {
    fixture = TestBed.createComponent(QuickExpensePage);
    fixture.detectChanges();
  }

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [QuickExpensePage],
      providers: [provideHttpClient(), provideHttpClientTesting(), provideRouter([])],
    }).compileComponents();
    http = TestBed.inject(HttpTestingController);
    toasts = TestBed.inject(ToastService);
  });

  afterEach(() => {
    http.verify();
  });

  describe('con los catálogos cargados', () => {
    beforeEach(() => {
      mount();
      answerCatalogues();
    });

    it('enseña solo lo de un gasto: sin conmutador de tipo y sin tags', () => {
      expect(amountField()).not.toBeNull();
      expect(host().querySelector('#quickDescription')).not.toBeNull();
      expect(host().querySelector('.fs-quick__kind')).toBeNull();
      expect(host().querySelector('#quickTags')).toBeNull();
    });

    it('ofrece solo las categorías que admiten egresos', () => {
      const names = Array.from(host().querySelectorAll('.fs-picker__option')).map((option) =>
        option.textContent?.trim(),
      );
      expect(names).toEqual(['Comida']);
    });

    it('deja el foco en el importe al abrir', () => {
      expect(document.activeElement).toBe(amountField());
    });

    it('registra un egreso con monto, categoría y descripción, y sin tags ni fecha', () => {
      typeAmount('18.50');
      typeDescription('  Almuerzo ');
      pickFirstCategory();

      submit();

      const request = http.expectOne({ method: 'POST', url: '/transactions' });
      expect(request.request.body).toEqual({
        amount: 18.5,
        currency: 'PEN',
        transactionTypeId: 2,
        categoryId: 4,
        description: 'Almuerzo',
      });
      request.flush(CREATED);
      answerCatalogues();
    });

    it('no envía nada sin monto', () => {
      pickFirstCategory();

      submit();

      http.expectNone('/transactions');
      expect(host().textContent).toContain('Escribe un monto mayor que cero');
    });

    it('no envía nada sin categoría', () => {
      typeAmount('18.50');

      submit();

      http.expectNone('/transactions');
      expect(host().textContent).toContain('Elige una categoría');
    });

    it('bloquea el botón mientras guarda y no envía dos veces', () => {
      typeAmount('18.50');
      pickFirstCategory();

      submit();
      expect(submitButton().disabled).toBe(true);
      expect(submitButton().textContent).toContain('Guardando');

      submit();

      const request = http.expectOne({ method: 'POST', url: '/transactions' });
      request.flush(CREATED);
      answerCatalogues();
    });

    it('confirma el registro, vacía el formulario y deja listo el siguiente', () => {
      typeAmount('18.50');
      typeDescription('Almuerzo');
      pickFirstCategory();

      submit();
      http.expectOne({ method: 'POST', url: '/transactions' }).flush(CREATED);
      // Guardar cambia el uso de las categorías, que es lo que las ordena.
      answerCatalogues();

      expect(toasts.toasts().map((toast) => toast.text)).toContain('Egreso registrado');
      expect(host().querySelector('.fs-capture__done')!.textContent).toContain(
        '1 gasto registrado',
      );
      expect(amountField().value).toBe('');
      expect(host().querySelector<HTMLInputElement>('#quickDescription')!.value).toBe('');
      expect(submitButton().disabled).toBe(false);
      expect(document.activeElement).toBe(amountField());

      typeAmount('5');
      pickFirstCategory();
      submit();
      http.expectOne({ method: 'POST', url: '/transactions' }).flush({ ...CREATED, id: 31 });
      answerCatalogues();

      expect(host().querySelector('.fs-capture__done')!.textContent).toContain(
        '2 gastos registrados',
      );
    });

    it('avisa del error de la API y conserva lo escrito para reintentar', () => {
      typeAmount('18.50');
      pickFirstCategory();

      submit();
      http
        .expectOne({ method: 'POST', url: '/transactions' })
        .flush(
          { code: 'CATEGORY_NOT_FOUND', message: 'Category not found with id: 4' },
          { status: 404, statusText: 'Not Found' },
        );
      fixture.detectChanges();

      expect(toasts.toasts().some((toast) => toast.tone === 'error')).toBe(true);
      expect(amountField().value).toBe('18.50');
      expect(submitButton().disabled).toBe(false);
      expect(host().querySelector('.fs-capture__done')!.textContent?.trim()).toBe('');
    });
  });

  it('espera a los catálogos antes de enseñar el formulario', () => {
    mount();

    expect(amountField()).toBeNull();
    expect(host().querySelector('.fs-capture__loading')).not.toBeNull();

    answerCatalogues();

    expect(amountField()).not.toBeNull();
  });

  it('no vuelve a pedir los catálogos si la hoja de registro ya los tiene', () => {
    TestBed.inject(TransactionEditorService).refreshCatalogues();
    http.expectOne('/transaction-types').flush(TYPES);
    http.expectOne('/categories').flush(CATEGORIES);
    http.expectOne('/tags').flush(TAGS);

    mount();

    http.expectNone('/transaction-types');
    expect(amountField()).not.toBeNull();
  });

  it('ofrece reintentar cuando los catálogos no llegan', () => {
    mount();
    http.expectOne('/transaction-types').flush(null, { status: 500, statusText: 'Error' });
    // forkJoin cancela las otras dos en cuanto una falla.
    http.match('/categories');
    http.match('/tags');
    fixture.detectChanges();

    expect(host().textContent).toContain('No se pudieron cargar tus categorías');

    host().querySelector<HTMLButtonElement>('.fs-alert .fs-btn')!.click();
    fixture.detectChanges();
    answerCatalogues();

    expect(amountField()).not.toBeNull();
  });
});
