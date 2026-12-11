import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { TransactionEditorService } from '../../core/transaction-editor.service';
import { QuickTransactionComponent } from '../dashboard/quick-transaction';

/**
 * Captura rápida de gastos: la pantalla a la que lleva un atajo del teléfono.
 *
 * No es un formulario nuevo, sino el mismo registro rápido del inicio en su variante de solo
 * gastos: monto, categoría, descripción opcional y la fecha plegada, que por defecto es ahora.
 * Guarda por el alta normal (`POST /transactions`), con las mismas reglas y la misma sesión,
 * así que lo apuntado aquí es un movimiento como cualquier otro.
 *
 * Los catálogos son los de la hoja de registro: si ya se pidieron no se vuelven a pedir por
 * venir aquí, y cada guardado los refresca porque el uso de cada categoría —que ordena las
 * fichas— cambia con él.
 *
 * Tras guardar, el formulario se vacía y el foco vuelve al importe, de modo que apuntar varios
 * gastos seguidos no cuesta ninguna navegación.
 */
@Component({
  selector: 'app-quick-expense',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [QuickTransactionComponent, RouterLink],
  templateUrl: './quick-expense.html',
  styleUrl: './quick-expense.scss',
})
export class QuickExpensePage {
  private readonly editor = inject(TransactionEditorService);

  protected readonly types = this.editor.types;
  protected readonly categories = this.editor.categories;
  protected readonly tags = this.editor.catalogue;
  protected readonly failed = this.editor.cataloguesFailed;

  /** Sin el tipo «egreso» no hay identificador que mandar: el formulario espera a tenerlo. */
  protected readonly ready = computed(() => this.types().some((type) => type.code === 'EXPENSE'));

  /**
   * Pide el foco del importe en cuanto se dibuja el formulario. Es lo único que se hace al
   * abrir esta pantalla, así que no hay motivo para esperar un toque.
   */
  protected readonly focusRequest = computed(() => (this.ready() ? 1 : null));

  /** Gastos apuntados desde que se abrió la pantalla, para confirmar que van entrando. */
  protected readonly savedCount = signal(0);

  constructor() {
    if (!this.ready()) {
      this.editor.refreshCatalogues();
    }
  }

  protected retry(): void {
    this.editor.refreshCatalogues();
  }

  protected onSaved(): void {
    this.savedCount.update((count) => count + 1);
    this.editor.refreshCatalogues();
  }

  protected onCatalogueChanged(): void {
    this.editor.refreshCatalogues();
  }
}
