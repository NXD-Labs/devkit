import { Dialog, DialogRef } from '@angular/cdk/dialog';
import { CdkTrapFocus } from '@angular/cdk/a11y';
import { SwUpdate } from '@angular/service-worker';
import { ChangeDetectionStrategy, Component, computed, effect, ElementRef, HostListener, inject, signal, viewChild } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { NavigationEnd, Router, RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { filter, map } from 'rxjs';
import { availableCategories, categoryById, searchTools, Tool, toolById, tools } from '../core/catalog';
import { AppState } from '../core/state';
import { IconComponent } from '../shared/icon';

@Component({
  selector: 'dk-command-menu',
  imports: [IconComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="command-menu">
      <div class="command-input">
        <dk-icon name="search" />
        <input cdkFocusInitial type="search" role="combobox" [attr.aria-label]="state.t('Buscar en todas las herramientas','Search all tools')"
          [placeholder]="state.t('Buscar herramientas…','Search tools…')" (input)="search($any($event.target).value)"
          (keydown)="handle($event)" aria-controls="command-results" aria-expanded="true" aria-autocomplete="list"
          [attr.aria-activedescendant]="results().length ? 'command-option-' + active() : null">
        <kbd>Esc</kbd>
      </div>
      <div class="command-results" id="command-results" role="listbox" [attr.aria-label]="state.t('Herramientas','Tools')">
        @for (tool of results(); track tool.id; let index = $index) {
          <button type="button" role="option" tabindex="-1" [id]="'command-option-' + index" [attr.aria-selected]="active() === index" [class.command-active]="active() === index" (pointerenter)="active.set(index)" (click)="choose(tool)">
            <dk-icon [name]="tool.icon" /><span>{{ state.label(tool.name) }}<small>{{ state.label(category(tool.category)!.label) }}</small></span>
            <dk-icon name="arrow-right" />
          </button>
        }
      </div>
      @if (!results().length) { <p class="empty command-empty" role="status">{{ state.t('No hay herramientas que coincidan.','No matching tools.') }}</p> }
      <footer><span><kbd>↑</kbd> <kbd>↓</kbd> {{ state.t('Navegar','Navigate') }}</span><span><kbd>↵</kbd> {{ state.t('Abrir','Open') }}</span></footer>
    </div>
  `,
})
export class CommandMenuComponent {
  readonly state = inject(AppState);
  private readonly ref = inject(DialogRef<Tool>);
  readonly category = categoryById;
  readonly results = signal<Tool[]>([...this.state.prefs().commandHistory.flatMap(id => toolById(id) ?? []), ...tools.filter(tool => !this.state.prefs().commandHistory.includes(tool.id))].slice(0, 12));
  readonly active = signal(0);

  search(value: string) {
    this.results.set(searchTools(value).slice(0, 12));
    this.active.set(0);
  }
  choose(tool: Tool) { this.state.recordCommand(tool.id); this.ref.close(tool); }
  handle(event: KeyboardEvent) {
    const results = this.results();
    if (!results.length) return;
    if (event.key === 'Enter') {
      event.preventDefault();
      this.choose(results[this.active()]);
    } else if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault();
      this.active.update(index => (index + (event.key === 'ArrowDown' ? 1 : -1) + results.length) % results.length);
      requestAnimationFrame(() => document.querySelector('.command-active')?.scrollIntoView({ block: 'nearest' }));
    }
  }
}

@Component({
  selector: 'dk-root',
  imports: [RouterOutlet, RouterLink, RouterLinkActive, IconComponent, CdkTrapFocus],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './app.component.html',
})
export class AppComponent {
  readonly state = inject(AppState);
  private readonly router = inject(Router);
  private readonly dialog = inject(Dialog);
  private readonly updates = inject(SwUpdate);
  readonly updateAvailable = signal(false);
  readonly installPrompt = signal<(Event & { prompt(): Promise<unknown> }) | null>(null);
  readonly categories = availableCategories;
  readonly collapsed = signal(false);
  readonly mobileOpen = signal(false);
  private readonly mainContent = viewChild<ElementRef<HTMLElement>>('main');
  private readonly mobileToggle = viewChild<ElementRef<HTMLButtonElement>>('mobileToggle');
  private readonly mobileClose = viewChild<ElementRef<HTMLButtonElement>>('mobileClose');
  readonly path = toSignal(this.router.events.pipe(
    filter((event): event is NavigationEnd => event instanceof NavigationEnd),
    map(event => event.urlAfterRedirects.split('?')[0]),
  ), { initialValue: '/' });
  readonly activeCategory = computed(() => {
    const [, page, id] = this.path().split('/');
    return page === 'tool' ? toolById(id)?.category : page === 'category' ? id : undefined;
  });
  readonly location = computed(() => {
    const [, page, id] = this.path().split('/');
    if (page === 'tool') {
      const tool = toolById(id);
      return tool ? this.state.label(tool.name) : this.state.t('Herramienta no disponible', 'Tool unavailable');
    }
    if (page === 'category') {
      const category = categoryById(id);
      return category ? this.state.label(category.label) : this.state.t('Categoría no disponible', 'Category unavailable');
    }
    switch (page) {
      case 'favorites': return this.state.t('Favoritos', 'Favorites');
      case 'recent': return this.state.t('Recientes', 'Recent');
      case 'settings': return this.state.t('Configuración', 'Settings');
      case 'privacy': return this.state.t('Privacidad', 'Privacy');
      case 'workflows': return 'Workflows';
      default: return this.state.t('Inicio', 'Home');
    }
  });

  constructor() {
    if (this.updates.isEnabled) this.updates.versionUpdates.subscribe(event => { if (event.type === 'VERSION_READY') this.updateAvailable.set(true); });
    effect(() => {
      document.title = this.path() === '/'
        ? this.state.t('DevKit | Herramientas de desarrollo', 'DevKit | Developer tools')
        : this.location() + ' | DevKit';
    });
    let previousPath = this.path();
    effect(() => {
      const path = this.path();
      if (path === previousPath) return;
      previousPath = path;
      this.closeMobile(false);
      requestAnimationFrame(() => {
        if (this.path() !== path) return;
        window.scrollTo(0, 0);
        this.mainContent()?.nativeElement.focus({ preventScroll: true });
      });
    });
  }

  @HostListener('window:beforeinstallprompt', ['$event'])
  onInstallPrompt(event: Event) { if ('prompt' in event && typeof event.prompt === 'function') { event.preventDefault(); this.installPrompt.set(event as Event & { prompt(): Promise<unknown> }); } }
  async install() { const event = this.installPrompt(); if (event) { this.installPrompt.set(null); await event.prompt(); } }
  reload() { location.reload(); }

  openMobile() {
    this.mobileOpen.set(true);
    requestAnimationFrame(() => this.mobileClose()?.nativeElement.focus());
  }

  closeMobile(restoreFocus = true) {
    if (!this.mobileOpen()) return;
    this.mobileOpen.set(false);
    if (restoreFocus) requestAnimationFrame(() => this.mobileToggle()?.nativeElement.focus());
  }

  @HostListener('window:resize')
  resize() {
    if (window.innerWidth > 720) this.closeMobile(false);
  }

  @HostListener('document:keydown', ['$event'])
  shortcut(event: KeyboardEvent) {
    if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'k') {
      event.preventDefault();
      this.openSearch();
    } else if (event.key === 'Escape') this.closeMobile();
  }

  openSearch() {
    if (this.dialog.openDialogs.length) return;
    this.closeMobile(false);
    const ref = this.dialog.open<Tool>(CommandMenuComponent, {
      ariaLabel: this.state.t('Paleta de comandos', 'Command palette'),
      panelClass: 'command-overlay',
      width: 'min(560px, calc(100vw - 28px))',
      autoFocus: 'input',
    });
    ref.closed.subscribe(tool => {
      if (tool) void this.router.navigateByUrl(tool.route);
    });
  }
}
