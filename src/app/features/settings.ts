import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { AppState, Theme } from '../core/state';
import { downloadText, readTextFile } from '../shared/browser';
import { IconComponent } from '../shared/icon';

@Component({
  selector: 'dk-settings',
  imports: [IconComponent, RouterLink],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="page-heading"><span class="tool-icon"><dk-icon name="settings" /></span><h1>{{ state.t('Configuración','Settings') }}</h1>
      <p>{{ state.t('Personaliza DevKit en este navegador.','Customize DevKit in this browser.') }}</p>
    </div>
    <div class="settings-grid">
      <section class="settings-panel">
        <h2>{{ state.t('Interfaz','Interface') }}</h2>
        <label class="settings-row"><span>{{ state.t('Idioma','Language') }}</span>
          <select [value]="state.language()" (change)="language($event)"><option value="es">Español</option><option value="en">English</option></select>
        </label>
        <label class="settings-row"><span>{{ state.t('Tema','Theme') }}</span>
          <select [value]="state.prefs().theme" (change)="theme($event)">
            <option value="dark">{{ state.t('Oscuro','Dark') }}</option><option value="light">{{ state.t('Claro','Light') }}</option><option value="system">{{ state.t('Sistema','System') }}</option>
          </select>
        </label>
      </section>
      <section class="settings-panel">
        <h2>{{ state.t('Editor','Editor') }}</h2>
        <label class="settings-row"><span>{{ state.t('Tamaño de fuente','Font size') }}</span>
          <select [value]="state.prefs().fontSize" (change)="font($event)">
            @for (size of sizes; track size) { <option [value]="size">{{ size }} px</option> }
          </select>
        </label>
        <label class="settings-row"><span>{{ state.t('Indentación JSON','JSON indentation') }}</span>
          <select [value]="state.prefs().indent" (change)="indent($event)">
            <option value="2">{{ state.t('2 espacios','2 spaces') }}</option><option value="4">{{ state.t('4 espacios','4 spaces') }}</option><option value="tab">{{ state.t('Tabulador','Tab') }}</option>
          </select>
        </label>
        <label class="settings-row"><span>{{ state.t('Editor avanzado','Advanced editor') }}</span><input type="checkbox" [checked]="state.prefs().advancedEditor" (change)="state.update({advancedEditor: $any($event.target).checked})"></label>
      </section>
      <section class="settings-panel">
        <h2>{{ state.t('Privacidad','Privacy') }}</h2>
        <label class="settings-row"><span>{{ state.t('Registrar herramientas abiertas','Track opened tools') }}</span>
          <input type="checkbox" [checked]="state.prefs().trackHistory" (change)="history($event)">
        </label>
        <p>{{ state.t('El historial contiene el identificador de la herramienta, la fecha y el número de accesos.', 'History contains the tool identifier, access date and visit count.') }}</p>
        <a routerLink="/recent">{{ state.t('Gestionar historial','Manage history') }}</a>
      </section>
      <section class="settings-panel">
        <h2>{{ state.t('Preferencias locales','Local preferences') }}</h2>
        <p>{{ state.t('El archivo incluye preferencias y favoritos.', 'The file includes preferences and favorites.') }}</p>
        <div class="controls">
          <input hidden type="file" accept=".json,application/json" #importer (change)="importFile($event)">
          <button class="button" type="button" (click)="importer.click()"><dk-icon name="upload" />{{ state.t('Importar','Import') }}</button>
          <button class="button" type="button" (click)="exportFile()"><dk-icon name="download" />{{ state.t('Exportar','Export') }}</button>
          <button class="button" type="button" (click)="confirmReset.set(!confirmReset())" [attr.aria-expanded]="confirmReset()">{{ state.t('Restablecer','Reset') }}</button>
        </div>
        @if (confirmReset()) {
          <div class="controls"><span>{{ state.t('¿Restablecer preferencias y favoritos?','Reset preferences and favorites?') }}</span>
            <button class="button danger" type="button" (click)="reset()">{{ state.t('Sí, restablecer','Yes, reset') }}</button>
          </div>
        }
        <p role="status">{{ message() }}</p>
      </section>
    </div>
    @if (state.storageError()) { <p class="notice" role="status">{{ state.t('El navegador no pudo acceder a todo el almacenamiento local.', 'The browser could not access all local storage.') }}</p> }
  `,
})
export class SettingsComponent {
  readonly state = inject(AppState);
  readonly sizes = Array.from({ length: 13 }, (_, index) => index + 12);
  readonly message = signal('');
  readonly confirmReset = signal(false);
  private value(event: Event) { return (event.target as HTMLSelectElement).value; }
  language(event: Event) { this.state.update({ language: this.value(event) === 'en' ? 'en' : 'es' }); }
  theme(event: Event) { this.state.update({ theme: this.value(event) as Theme }); }
  font(event: Event) { this.state.update({ fontSize: Number(this.value(event)) }); }
  indent(event: Event) {
    const value = this.value(event);
    this.state.update({ indent: value === '4' ? 4 : value === 'tab' ? 'tab' : 2 });
  }
  history(event: Event) { this.state.update({ trackHistory: (event.target as HTMLInputElement).checked }); }
  reset() {
    this.state.reset();
    this.confirmReset.set(false);
    this.message.set(this.state.t('Preferencias restablecidas.', 'Preferences reset.'));
  }
  exportFile() { downloadText(JSON.stringify(this.state.prefs(), null, 2), 'devkit-preferences.json', 'application/json'); }
  async importFile(event: Event) {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];
    input.value = '';
    if (!file) return;
    try {
      this.state.importPreferences(await readTextFile(file));
      this.message.set(this.state.t('Preferencias importadas.', 'Preferences imported.'));
    } catch { this.message.set(this.state.t('Selecciona un archivo de preferencias JSON válido de hasta 1 MiB.', 'Choose a valid JSON preferences file up to 1 MiB.')); }
  }
}

@Component({
  selector: 'dk-privacy',
  imports: [IconComponent, RouterLink],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="page-heading"><span class="tool-icon"><dk-icon name="shield-check" /></span><h1>{{ state.t('Privacidad','Privacy') }}</h1>
      <p>{{ state.t('Tus archivos y datos se procesan en este navegador.','Your files and data are processed in this browser.') }}</p>
    </div>
    <article class="settings-panel prose-page">
      <h2>{{ state.t('Procesamiento y almacenamiento','Processing and storage') }}</h2>
      <p>{{ state.t('Las entradas, resultados, contraseñas y JWT se mantienen en memoria durante el uso. Copiar o descargar guarda una copia explícita fuera de DevKit.', 'Inputs, outputs, passwords and JWTs stay in memory during use. Copying or downloading explicitly saves a copy outside DevKit.') }}</p>
      <p>{{ state.t('LocalStorage guarda preferencias y favoritos. IndexedDB guarda identificadores, fechas y frecuencia de acceso si el historial está activado.', 'LocalStorage holds preferences and favorites. IndexedDB holds tool identifiers, dates and visit counts when history is on.') }}</p>
      <a routerLink="/settings">{{ state.t('Abrir configuración','Open settings') }}</a>
      <h2>{{ state.t('Conexión a Internet','Internet connection') }}</h2>
      <p>{{ state.t('El navegador descarga y puede almacenar en caché los recursos estáticos de DevKit. Abrir un enlace externo solicita su destino. DevKit no incluye telemetría ni publicidad.', 'Your browser downloads and may cache DevKit static assets. Opening an external link requests its destination. DevKit includes no telemetry or advertising.') }}</p>
      <p>{{ state.t('Mantén DevKit abierto con conexión hasta que el indicador de la barra lateral muestre «Disponible sin conexión».', 'Keep DevKit open while online until the sidebar displays “Ready offline”.') }}</p>
      <p>{{ state.t('El cliente REST transmite la petición al endpoint indicado al pulsar Enviar. Las demás herramientas procesan sus entradas localmente. Los archivos que exportes son copias explícitas.', 'The REST client transmits the request to the selected endpoint when you press Send. Other tools process inputs locally. Exported files are explicit copies.') }}</p>
    </article>
  `,
})
export class PrivacyComponent { readonly state = inject(AppState); }
